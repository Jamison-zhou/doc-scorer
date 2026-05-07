/**
 * instrumentation.ts — Next.js 14 启动 hook(P3 Task 12 顺手做)
 * ==============================================================
 *
 * 角色定位
 * --------
 * Next.js 14 内置 instrumentation hook:进程启动时自动调用 register() 一次。
 * 用来在所有 API route handler 接到首请求之前完成 detection queue 的:
 *   1. handler 注册(getDetectionQueue 单例 init)
 *   2. DB 重启恢复:扫 status ∈ {queued, running} 的 run 重新入队
 *   3. SIGTERM graceful drain 监听
 *
 * 这样后续 Task 13/14/15 的 route handler 不再需要操心 bootstrap 时机,
 * 也避免了"首请求触发 lazy bootstrap → 启动延迟"的问题。
 *
 * 为何只在 nodejs runtime 跑
 * --------------------------
 * Next.js 同一份 instrumentation.ts 会在 nodejs / edge 两套 runtime 都
 * 加载。queueBootstrap 依赖 prisma + node:fs + process.on,只能在 nodejs
 * runtime 下工作。检查 NEXT_RUNTIME 环境变量跳过 edge。
 *
 * 启用条件
 * --------
 * Next.js 14 默认不加载 instrumentation.ts —— 需在 next.config.mjs 设置
 * `experimental.instrumentationHook = true`。本 task 已配置。
 *
 * 失败不阻断启动
 * --------------
 * bootstrapDetectionQueue 内部已经 try/catch + notifyAdmin 兜底,任何 DB
 * 异常都不会让 Next.js 启动失败 —— 启动后新请求仍能正常 enqueue,只是
 * 重启前残留的 run 不会被自动恢复(等下次启动)。
 *
 * 测试
 * ----
 * 不直接测 register():Next.js 自己负责调用时机。queueBootstrap 的 idempotent
 * + restoreFromDb 行为已在 lib/platform/queueBootstrap.ts 测过。
 */

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // ------------------------------------------------------------------
  // 进程稳定钩子 (审查报告 🔴 #6)
  // ------------------------------------------------------------------
  // worker 与 Next.js 同进程跑，任何异步 throw 不被 catch 都可能让进程崩溃。
  // 这里挂两个兜底 handler：至少 console.error 记录，不强制退出进程。
  // 真正的业务错误应由 detectionWorker / queue 内部 catch 处理；这两个 handler
  // 是最后一道防线，防止不明来源的异步异常静默崩溃。
  process.on("unhandledRejection", (reason: unknown) => {
    // eslint-disable-next-line no-console
    console.error("[process] unhandledRejection — 未被捕获的 Promise rejection:", reason);
    // 不 process.exit — 让 Next.js 继续响应其他请求
  });

  process.on("uncaughtException", (err: Error) => {
    // eslint-disable-next-line no-console
    console.error("[process] uncaughtException — 未被捕获的同步异常:", err);
    // 不 process.exit — 与上面保持一致，运维可通过 docker logs 看到并介入
  });

  // 动态 import:edge runtime 即便误匹配也不会 parse prisma 等 nodejs-only 依赖
  const { bootstrapDetectionQueue } = await import("@/lib/platform/queueBootstrap");
  await bootstrapDetectionQueue();

  // ------------------------------------------------------------------
  // R2: LLMCallTrace 90 天自动清理（仅 production）
  // ------------------------------------------------------------------
  // LLMCallTrace 预测 12 个月 ~100 GB（审查报告 R2）。
  // 每 24h 自动清理 90 天前的行，将磁盘占用控制在可接受范围。
  // dev 环境不跑（避免丢失调试 trace）。
  if (process.env.NODE_ENV === "production") {
    const { purgeOldTraces } = await import("@/lib/platform/maintenance/purgeOldTraces");
    setInterval(async () => {
      try {
        const n = await purgeOldTraces(90);
        // eslint-disable-next-line no-console
        console.log(`[cron] purgeOldTraces: 清理 ${n} 行 LLMCallTrace`);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error("[cron] purgeOldTraces 失败:", e);
      }
    }, 24 * 3600 * 1000);
  }

  // ------------------------------------------------------------------
  // 飞书通知 sink（阶段 1 上线后按需启用）
  // ------------------------------------------------------------------
  // 如需接飞书 webhook，在此处取消注释并设置 FEISHU_WEBHOOK_URL 环境变量：
  //
  // const { _setNotifierSinkForFeishu } = await import("@/lib/platform/notifier");
  // const feishuUrl = process.env.FEISHU_WEBHOOK_URL;
  // if (feishuUrl) {
  //   _setNotifierSinkForFeishu(feishuUrl);
  //   console.log("[instrumentation] 飞书通知 sink 已启用");
  // }
}
