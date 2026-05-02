/**
 * lib/platform/queue.ts
 *
 * 内存 job queue + worker pool(P3 Task 10,Slim Edition 合并 plan Task 11+13)。
 *
 * 职责
 * ----
 * - 通用 job 调度框架:enqueue / drain / size / activeCount
 * - max N concurrent worker pool(默认 10,spec §1.3)
 * - handler 由调用方在构造时注入,本模块不知道具体 detection 业务
 * - handler 异常 → onError 回调(调用方决定是否上报 notifier),不重启该 job
 *   (避免无限重试;Task 11 / Task 12 内部决定要不要重试)
 * - 单例 export getDetectionQueue:Next.js 跨请求 + dev hot reload 兼容
 *
 * 进程重启行为(spec §1.3)
 * -------------------------
 * 内存 queue 在进程重启后丢失 pending job。DB DetectionRun.status="queued/running"
 * 的 row 由 Task 11/12 的 worker bootstrap 时主动扫描重新入队(本模块不实现 DB 扫描,
 * 因为 queue 框架与 DB schema 解耦)。
 *
 * 与 plan 的对应
 * --------------
 * - Plan §Task 11 接口契约严格遵守:DetectionJob / DetectionQueue class /
 *   QueueOptions { maxConcurrent, handler, onError } / enqueue / drain / size /
 *   activeCount / getDetectionQueue 单例工厂。
 * - Plan §Task 13 的 queueBootstrap.ts 推迟到 Task 12(detectionWorker.ts)落地后
 *   再独立成文件——本 task 提前合并会因 import 不存在的 processDetectionJob 编译失败。
 *   getDetectionQueue 已是单例,Task 11 调 getDetectionQueue(processDetectionJob)
 *   即完成 bootstrap,bootstrap 文件本身不超过 5 行。
 */

export interface DetectionJob {
  runId: string;
  userId: string;
  fileId: string;
}

export type JobHandler = (job: DetectionJob) => Promise<void>;

export interface QueueOptions {
  /** 同时并发执行的 job 数上限,默认从 env MAX_CONCURRENT_DETECTIONS 读,fallback 10 */
  maxConcurrent: number;
  /** 单 job 处理函数(由 Task 11/12 注入真正 detection 业务) */
  handler: JobHandler;
  /**
   * handler 抛异常时的回调。
   * 注意:本模块**不会**自动调 notifyAdmin——业务层(detectionWorker)自己决定怎么处理
   * 失败(可能要写 DB.status=failed + 调 notifier)。queue 只保证 worker pool 不挂。
   */
  onError?: (job: DetectionJob, err: unknown) => void;
}

export class DetectionQueue {
  private pending: DetectionJob[] = [];
  private active = 0;
  private opts: QueueOptions;
  private drainResolvers: Array<() => void> = [];

  constructor(opts: QueueOptions) {
    if (opts.maxConcurrent < 1) {
      throw new Error(`maxConcurrent must be >= 1, got ${opts.maxConcurrent}`);
    }
    this.opts = opts;
  }

  /**
   * 入队一个 job。
   * 不去重——重复 enqueue 同 runId 允许(简单设计,DB 那边 detectionWorker 通过
   * runId 主键 + status 状态机自然幂等;两次跑同一 runId 第二次会发现 status 已
   * completed/failed 跳过)。
   */
  async enqueue(job: DetectionJob): Promise<void> {
    this.pending.push(job);
    this.tick();
  }

  /** pending + active 总数 */
  size(): number {
    return this.pending.length + this.active;
  }

  /** 当前正在跑的 job 数(0..maxConcurrent) */
  activeCount(): number {
    return this.active;
  }

  /** 等待中的 job 数 */
  pendingCount(): number {
    return this.pending.length;
  }

  /** 等所有(pending + active)清空。可多次调用。 */
  async drain(): Promise<void> {
    if (this.size() === 0) return;
    return new Promise((r) => this.drainResolvers.push(r));
  }

  // ------------------- internals -------------------

  private tick(): void {
    while (this.active < this.opts.maxConcurrent && this.pending.length > 0) {
      const job = this.pending.shift()!;
      this.active++;
      // run 是 fire-and-forget — 不 await,让 while 继续填满 worker pool
      void this.run(job);
    }
  }

  private async run(job: DetectionJob): Promise<void> {
    try {
      await this.opts.handler(job);
    } catch (err) {
      // handler 异常不重启 job,只回调通知调用方
      try {
        this.opts.onError?.(job, err);
      } catch {
        // onError 自己炸了也吞掉——基础设施模块不能让 worker pool 挂
      }
    } finally {
      this.active--;
      this.tick();
      if (this.size() === 0 && this.drainResolvers.length > 0) {
        const rs = this.drainResolvers.splice(0);
        rs.forEach((r) => r());
      }
    }
  }
}

// ====================== 单例 ======================
//
// Next.js 同进程内跨请求共享 queue,且 dev 模式 hot reload 不重置(挂 globalThis)。
// 首次调用必须传 handler;后续调用可省 handler(返回已存在单例)。
//
// 决策:不用 setHandler 注入(plan 没这设计;且首次调用必须 handler 才能 init,
// 避免出现"还没 setHandler 就 enqueue → handler undefined"的 footgun)。
// Task 11 的 detectionWorker.ts 调用 getDetectionQueue(processDetectionJob) 即可。

const GLOBAL_KEY = "__doc_scorer_detection_queue__";

interface GlobalWithQueue {
  [GLOBAL_KEY]?: DetectionQueue;
}

export function getDetectionQueue(handler?: JobHandler): DetectionQueue {
  const g = globalThis as unknown as GlobalWithQueue;
  if (!g[GLOBAL_KEY]) {
    if (!handler) {
      throw new Error(
        "Queue not initialized: must pass handler on first call to getDetectionQueue()",
      );
    }
    const maxConcurrent = Number(process.env.MAX_CONCURRENT_DETECTIONS ?? 10);
    g[GLOBAL_KEY] = new DetectionQueue({
      maxConcurrent: Number.isFinite(maxConcurrent) && maxConcurrent > 0 ? maxConcurrent : 10,
      handler,
      onError: (job, err) => {
        // queue 默认 onError:写 stderr 让运维能看到;业务层(detectionWorker)
        // 自己实现的 handler 内部应该已经 try/catch 把失败写到 DB,所以这里抵达
        // 通常意味着 handler 的 catch 又抛了 — 真·灾难场景。
        // eslint-disable-next-line no-console
        console.error(`[queue] job ${job.runId} unhandled handler error:`, err);
      },
    });
  }
  return g[GLOBAL_KEY]!;
}

/** 测试 only:重置单例(每个 test case 独立) */
export function _resetDetectionQueueSingletonForTest(): void {
  const g = globalThis as unknown as GlobalWithQueue;
  delete g[GLOBAL_KEY];
}
