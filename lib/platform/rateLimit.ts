/**
 * lib/platform/rateLimit.ts
 *
 * 两层限流(P3 Task 9):
 *   1. 全局 LLM token bucket(进程级内存):RATE_LIMIT_LLM_PER_MIN(默认 60)
 *      - 经典 token bucket 算法,容量 = N,refill rate = N/60 per second
 *      - consume() 异步等可用 token,maxWaitMs(默认 30000)后 throw RateLimitTimeoutError
 *      - P3 单进程内存版,P5 多进程时换 Redis 实现,接口稳定
 *      - 不在本 task 集成到 llm.ts(留 Task 11 Worker handler)
 *
 *   2. 用户日配额(DB 持久):DEFAULT_DAILY_QUOTA(默认 100),User.daily_quota 可 override
 *      - checkUserDailyQuota(userId) 查 DetectionRun 今日计数与配额比对
 *      - today 窗口用 Asia/Shanghai 0:00 (与 dateRange.ts 对齐),跨日自动重置
 *      - 不在本 task 集成到 API route(留 Task 12 POST /api/detect)
 *
 * 计数实现说明
 * ------------
 * DetectionRun schema 没有自己的 created_at 字段,只有 started_at / completed_at(都
 * 可能为 null,且 started_at 是 worker pick 时刻而非提交时刻),无法直接统计今日"已
 * 发起的检测请求数"。改用关联 file.uploaded_at —— 用户每发起一次检测都会先上传文件,
 * 所以"今日 uploaded_at >= UTC 0:00 的 file 关联出的 detectionRun 数"即等价于"今日
 * 已发起的检测次数",对配额限流足够准确。
 *
 * 测试约束
 * --------
 * - Token bucket:vi.useFakeTimers + 暴露 refill() / available()
 * - Quota:vi.mock("./db"),内存假表
 */

import { db } from "./db";

// ============================================================
// 全局 LLM token bucket(内存)
// ============================================================

/** consume 等待 token 超时的标志型错误,API/Worker 层应映射成 503 + 重试提示 */
export class RateLimitTimeoutError extends Error {
  readonly code = "RATE_LIMIT_TIMEOUT" as const;
  constructor(public readonly waitedMs: number, public readonly maxWaitMs: number) {
    super(`acquire token timed out after ${waitedMs}ms (max=${maxWaitMs}ms)`);
    this.name = "RateLimitTimeoutError";
  }
}

export interface TokenBucket {
  /**
   * 消费 n 个 token(默认 1)。
   * 桶不足时排队等待 refill,超过 maxWaitMs throw RateLimitTimeoutError。
   * 同一 bucket 多个 consumer 排队是 unfair —— Promise microtask 调度顺序,
   * 不保证 FIFO,但不会饥饿(每 wakeup 都重新尝试)。
   */
  consume(n?: number): Promise<void>;
  /** 当前可用 token 数(测试 / 监控用,内部会先 refill 再返回) */
  available(): number;
  /** 内部:基于时间增量补 token(暴露便于测试 vi.useFakeTimers + advanceTimersByTime) */
  refill(): void;
}

interface TokenBucketOpts {
  capacity: number;
  refillPerSec: number;
  /** 默认 30000 (30s) */
  maxWaitMs?: number;
}

class InMemoryTokenBucket implements TokenBucket {
  private tokens: number;
  private lastRefill: number;
  private readonly capacity: number;
  private readonly refillPerMs: number;
  private readonly maxWaitMs: number;

  constructor(opts: TokenBucketOpts) {
    if (opts.capacity <= 0) {
      throw new Error(`TokenBucket: capacity must be > 0, got ${opts.capacity}`);
    }
    if (opts.refillPerSec <= 0) {
      throw new Error(`TokenBucket: refillPerSec must be > 0, got ${opts.refillPerSec}`);
    }
    this.capacity = opts.capacity;
    this.refillPerMs = opts.refillPerSec / 1000;
    this.maxWaitMs = opts.maxWaitMs ?? 30_000;
    this.tokens = opts.capacity;
    this.lastRefill = Date.now();
  }

  refill(): void {
    const now = Date.now();
    const elapsed = now - this.lastRefill;
    if (elapsed <= 0) return; // fake timer 倒退 / 同毫秒,不补
    const add = elapsed * this.refillPerMs;
    this.tokens = Math.min(this.capacity, this.tokens + add);
    this.lastRefill = now;
  }

  available(): number {
    this.refill();
    return this.tokens;
  }

  async consume(n = 1): Promise<void> {
    if (n <= 0) return; // 0 / 负数当 noop,不报错
    if (n > this.capacity) {
      // 一次要的比桶还大,永远拿不到——立刻判超时,免无限等
      throw new RateLimitTimeoutError(0, this.maxWaitMs);
    }
    const start = Date.now();
    // 自旋 + 短 sleep:每次循环先 refill,够则扣减返回;不够则算出"还差多少 token"
    // 转成需等的毫秒,sleep 后重试。短 sleep 保证 fake timer 测试可控。
    // 使用 setTimeout 而不是 setImmediate,fake timer 才能 advance。
    // eslint-disable-next-line no-constant-condition
    while (true) {
      this.refill();
      if (this.tokens >= n) {
        this.tokens -= n;
        return;
      }
      const waited = Date.now() - start;
      if (waited >= this.maxWaitMs) {
        throw new RateLimitTimeoutError(waited, this.maxWaitMs);
      }
      const need = n - this.tokens;
      const msToWait = Math.max(1, Math.ceil(need / this.refillPerMs));
      const remaining = this.maxWaitMs - waited;
      const sleepMs = Math.min(msToWait, remaining);
      await new Promise<void>((resolve) => setTimeout(resolve, sleepMs));
    }
  }
}

export function createTokenBucket(opts: TokenBucketOpts): TokenBucket {
  return new InMemoryTokenBucket(opts);
}

/**
 * 默认进程级单例,从 env RATE_LIMIT_LLM_PER_MIN 读容量(默认 60)。
 * Task 11 Worker 在调 LLM 前 await llmTokenBucket.consume()。
 */
const RATE_LIMIT_LLM_PER_MIN = (() => {
  const raw = process.env.RATE_LIMIT_LLM_PER_MIN;
  if (!raw) return 60;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 60;
  return Math.floor(n);
})();

export const llmTokenBucket: TokenBucket = createTokenBucket({
  capacity: RATE_LIMIT_LLM_PER_MIN,
  // refill 速率:每秒补 capacity/60 个 token,这样 60 秒补满
  refillPerSec: RATE_LIMIT_LLM_PER_MIN / 60,
});

// ============================================================
// 用户日配额(DB)
// ============================================================

const DEFAULT_DAILY_QUOTA = (() => {
  const raw = process.env.DEFAULT_DAILY_QUOTA;
  if (!raw) return 100;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 100;
  return Math.floor(n);
})();

export interface QuotaCheckResult {
  allowed: boolean;
  used: number;
  limit: number;
  /** 下个 Asia/Shanghai 0:00,前端可据此显示 "X 小时后重置" */
  resetAt: Date;
}

const SH_OFFSET_MS = 8 * 60 * 60 * 1000;

function nowShParts(now: Date = new Date()): { year: number; month: number; day: number } {
  const shView = new Date(now.getTime() + SH_OFFSET_MS);
  return {
    year: shView.getUTCFullYear(),
    month: shView.getUTCMonth(),
    day: shView.getUTCDate(),
  };
}

/** Asia/Shanghai 当日 0:00 对应的 UTC Date (与 dateRange.ts 一致) */
function todayShStart(now: Date = new Date()): Date {
  const { year, month, day } = nowShParts(now);
  return new Date(Date.UTC(year, month, day, -8, 0, 0));
}

/** 明日 Asia/Shanghai 0:00 (配额重置时刻) */
function tomorrowShStart(now: Date = new Date()): Date {
  const { year, month, day } = nowShParts(now);
  return new Date(Date.UTC(year, month, day + 1, -8, 0, 0));
}

/**
 * 检查用户今日检测请求是否仍在配额内。
 *
 * 并发安全:用 PG advisory xact lock 保证"检查 + 计数"原子性。
 * `pg_advisory_xact_lock` 在事务结束时自动释放,同一 userId hash 的
 * 并发请求会串行化,避免竞态漏算。
 *
 * 不是"自增"——计数源是真实 DetectionRun 行,本函数只读不写。
 * Task 12 POST /api/detect 入队前调用,allowed=false 时返回 429 +
 * resetAt header 让客户端知道何时重试。
 *
 * user 不存在 → allowed=false(防御性,正常路径已被 middleware 拦掉)。
 */
export async function checkUserDailyQuota(userId: string): Promise<QuotaCheckResult> {
  const start = todayShStart();
  const reset = tomorrowShStart();

  return db.$transaction(async (tx) => {
    // 用 hashtextextended 把 cuid 字符串映射为 bigint,作为 advisory lock key。
    // pg_advisory_xact_lock 在事务结束时自动释放,保证"查配额 + 计数"的原子性。
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { daily_quota: true },
    });

    if (!user) {
      return { allowed: false, used: 0, limit: 0, resetAt: reset };
    }

    // daily_quota = null → 无上限 (admin/director/pm 默认),limit 设 Infinity 表示
    if (user.daily_quota === null) {
      const used = await tx.detectionRun.count({
        where: { user_id: userId, file: { uploaded_at: { gte: start } } },
      });
      return { allowed: true, used, limit: Number.POSITIVE_INFINITY, resetAt: reset };
    }

    const limit = user.daily_quota ?? DEFAULT_DAILY_QUOTA;

    // 计数:今日(Asia/Shanghai)上传的文件所触发的 detection run 数。
    // 见文件头注释关于为何走 file.uploaded_at 而不是 DetectionRun 自身字段。
    const used = await tx.detectionRun.count({
      where: {
        user_id: userId,
        file: { uploaded_at: { gte: start } },
      },
    });

    return {
      allowed: used < limit,
      used,
      limit,
      resetAt: reset,
    };
  });
}

// 测试 only:导出常量便于断言
/**
 * 在 advisory lock 内校验配额 (供 POST /api/detect 与 check 同事务化, 防 TOCTOU).
 * 返回 null 表示仍有余量; 否则返回 QuotaCheckResult(allowed=false).
 */
export async function assertDailyQuotaInTx(
  tx: Pick<typeof db, "$executeRaw" | "user" | "detectionRun">,
  userId: string,
): Promise<QuotaCheckResult | null> {
  const start = todayShStart();
  const reset = tomorrowShStart();

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;

  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { daily_quota: true },
  });
  if (!user) {
    return { allowed: false, used: 0, limit: 0, resetAt: reset };
  }

  const used = await tx.detectionRun.count({
    where: { user_id: userId, file: { uploaded_at: { gte: start } } },
  });

  if (user.daily_quota === null) {
    return null;
  }

  const limit = user.daily_quota ?? DEFAULT_DAILY_QUOTA;
  if (used < limit) return null;
  return { allowed: false, used, limit, resetAt: reset };
}

export const _internals = {
  DEFAULT_DAILY_QUOTA,
  RATE_LIMIT_LLM_PER_MIN,
  todayShStart,
  tomorrowShStart,
};
