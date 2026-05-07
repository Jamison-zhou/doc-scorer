/**
 * lib/platform/queueBootstrap.ts
 *
 * 把 detectionWorker handler 注入 queue 单例,并完成进程启动的两件事:
 *   1. 重启恢复:扫描 DetectionRun.status ∈ {queued, running} 的 row,
 *      重新 enqueue。spec §1.3 内存 queue 重启即丢 pending,DB 是真相源。
 *      status="running" 是异常关闭遗留(进程 kill 时 worker 在跑),
 *      重新跑等价于幂等 — handler 本身就是状态机入口,会重置 started_at。
 *   2. Graceful shutdown:挂 SIGTERM,容器 stop 时 await queue.drain() 让
 *      in-flight job 跑完,避免 DB.status="running" 永远卡住。
 *
 * 设计要点
 * --------
 * - **idempotent**:bootstrapped flag 防止多次 import / hot reload 重复挂 listener
 * - 失败不抛:bootstrap 是后台任务,DB query 失败只 log + notifier,不阻断 API import
 * - 单元可测:暴露 _resetBootstrapForTest + restoreFromDb / handleSigterm 内部接缝
 *
 * 调用时机(由 Phase C Task 14 决定)
 * ---------------------------------
 * POST /api/detect 模块顶层 import 时调一次即可(Next.js route module
 * 是 lazy 加载,首请求触发)。或更优雅:Next.js 14 instrumentation.ts。
 * 本模块不主动调,留给 caller。
 *
 * 与 plan 的对应
 * --------------
 * Plan §Task 13 只要求 `ensureQueue() = getDetectionQueue(processDetectionJob)`,
 * 但 spec §1.3 "重启 pending 丢失" + 用户隐患清单的 SIGTERM 要求要在 bootstrap
 * 阶段做。本模块在 plan 极简版基础上加这两件事,**保留 ensureQueue 同名 export**
 * 不破坏 plan 给 Task 14 准备的 import 名。
 */

import { db } from "./db";
import { getDetectionQueue, type DetectionQueue } from "./queue";
import { processDetectionJob } from "./detectionWorker";
import { notifyAdmin } from "./notifier";

let bootstrapped = false;

/**
 * 仅注册 handler,不做 DB 扫描和 SIGTERM 挂载。
 * 给纯本地小测试 / 不需要恢复语义的场景用(plan §Task 13 极简版语义)。
 *
 * 主路径请用 bootstrapDetectionQueue()。
 */
export function ensureQueue(): DetectionQueue {
  return getDetectionQueue(processDetectionJob);
}

/**
 * 完整 bootstrap:idempotent。
 *   1. 注册 handler(getDetectionQueue 单例)
 *   2. 扫描 DB 把残留 queued/running 重新入队
 *   3. 挂 SIGTERM 做 graceful drain
 * 多次调用安全(第 2/3 次是 noop)。
 */
export async function bootstrapDetectionQueue(): Promise<DetectionQueue> {
  const queue = ensureQueue();
  if (bootstrapped) return queue;
  bootstrapped = true;

  // 重启恢复
  try {
    await restoreFromDb(queue);
  } catch (e) {
    // 不阻断 — 后续新请求仍能正常 enqueue
    // eslint-disable-next-line no-console
    console.error("[queueBootstrap] restoreFromDb failed:", e);
    await notifyAdmin("error", "queue bootstrap restore failed", {
      error: (e as Error)?.message ?? String(e),
    });
  }

  // Graceful shutdown:仅在 Node 进程环境挂(测试 / edge runtime 跳过)
  if (typeof process !== "undefined" && typeof process.on === "function") {
    // 复用同一个 drain 逻辑，避免重复
    const gracefulShutdown = (signal: string) => {
      // void:fire-and-forget,signal handler 同步返回,Node 等 active handle 自然 drain
      // eslint-disable-next-line no-console
      console.log(`[queueBootstrap] ${signal} received, draining queue...`);
      queue
        .drain()
        .then(() => {
          // eslint-disable-next-line no-console
          console.log("[queueBootstrap] queue drained, exiting");
          process.exit(0);
        })
        .catch((err) => {
          // eslint-disable-next-line no-console
          console.error("[queueBootstrap] drain failed:", err);
          process.exit(1);
        });
    };

    // docker stop 发 SIGTERM；本地 Ctrl+C / kill -INT 发 SIGINT
    // 审查报告 🟡 #15
    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));
  }

  return queue;
}

/**
 * 把 DB 里 status ∈ {queued, running} 的 run 全部重新 enqueue。
 * 暴露给单测验证 idempotent + restart-recovery 行为。
 *
 * 状态机修复 (代码审查 2026-05-05):
 *   崩溃前 status="running" 的 run,如果直接 re-enqueue 而保留 running,
 *   会迷惑日志/前端"这个 run 一直在 running 但其实没有 worker 在跑"。
 *   所以 restore 时把 running 全部重置为 queued (保持单调流转 queued → running → completed/failed)。
 *
 * 🟡 #4 时间窗判定 (代码审查 2026-05-07):
 *   只重置"启动超过 10 分钟仍 running"的 run, 推断真死了。
 *   < 10 分钟的 running 视为"内存中 worker 仍在跑"不动它, 避免:
 *     - 进程 hot-reload (Next.js dev) 中, worker 还在跑 + DB 又 enqueue 一份 → 并发覆盖
 *     - 容器优雅 SIGTERM 未真完成时同样的并发风险
 *   如果真死了, 下次 restart 时 cutoff 已过会被处理。
 */
const STALE_RUNNING_THRESHOLD_MS = 10 * 60 * 1000; // 10 分钟

export async function restoreFromDb(queue: DetectionQueue): Promise<number> {
  // 先把"启动 > 10 分钟仍 running"的 run 重置回"queued",避免脏状态 + 并发覆盖
  const cutoff = new Date(Date.now() - STALE_RUNNING_THRESHOLD_MS);
  const reset = await db.detectionRun.updateMany({
    where: {
      status: "running",
      started_at: { lt: cutoff },
    },
    data: { status: "queued" },
  });
  if (reset.count > 0) {
    console.warn(`[queueBootstrap] reset ${reset.count} stale "running" runs (started_at < ${cutoff.toISOString()}) back to "queued"`);
  }
  const stale = await db.detectionRun.findMany({
    where: { status: "queued" },
    select: { id: true, user_id: true, file_id: true },
    take: 500, // Y5: 防 OOM；正常情况下 queued 不超个位数，≥500 说明 worker 卡死
    orderBy: { started_at: "asc" },
  });
  if (stale.length === 500) {
    console.warn(`[queueBootstrap] 启动时发现 ≥500 queued runs，可能 worker 卡死，请人工排查`);
  }
  for (const row of stale) {
    await queue.enqueue({
      runId: row.id,
      userId: row.user_id,
      fileId: row.file_id,
    });
  }
  return stale.length;
}

/** 测试 only:复位 bootstrapped flag 让多用例独立。 */
export function _resetBootstrapForTest(): void {
  bootstrapped = false;
}

/** 测试 only:观察当前是否已 bootstrap 完成(用于单测断言 idempotent)。 */
export function _isBootstrappedForTest(): boolean {
  return bootstrapped;
}
