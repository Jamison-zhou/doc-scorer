/**
 * lib/platform/rateLimit.test.ts
 *
 * 覆盖:
 *   Token bucket — capacity / consume / refill / 超时 / 批量 / overflow / multi-consumer
 *   User quota   — default quota / 部分用 / 满额 / resetAt / 跨日 / user 不存在
 *
 * mock 策略:
 *   - Token bucket:不 mock db,用 vi.useFakeTimers + vi.advanceTimersByTimeAsync
 *   - Quota:vi.mock("./db") 内存假表(沿用 auth-lockout.test 同款模式)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// ---- mock db (必须在 import rateLimit 之前) ----
// vi.hoisted 保证这些句柄在 vi.mock 工厂执行前已经初始化
const { txUserFindUnique, txDetectionRunCount, txExecuteRaw } = vi.hoisted(() => ({
  txUserFindUnique: vi.fn(),
  txDetectionRunCount: vi.fn(),
  txExecuteRaw: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./db", () => {
  return {
    db: {
      user: {
        findUnique: vi.fn(),
      },
      detectionRun: {
        count: vi.fn(),
      },
      // $transaction: 透传给回调,回调收到 tx 对象
      $transaction: vi.fn(async (cb: (tx: unknown) => unknown) =>
        cb({
          $executeRaw: txExecuteRaw,
          user: { findUnique: txUserFindUnique },
          detectionRun: { count: txDetectionRunCount },
        })
      ),
    },
  };
});

import {
  createTokenBucket,
  RateLimitTimeoutError,
  checkUserDailyQuota,
  _internals,
} from "./rateLimit";
import { db } from "./db";

// quota 测试里用 tx-level mocks (checkUserDailyQuota 跑在事务内)
const mockFindUnique = txUserFindUnique;
const mockCount = txDetectionRunCount;
// 让 top-level db.user.findUnique / db.detectionRun.count 也有引用 (token bucket 测试不用 db)
void (db.user.findUnique as unknown as ReturnType<typeof vi.fn>);
void (db.detectionRun.count as unknown as ReturnType<typeof vi.fn>);

// ============================================================
// Token bucket
// ============================================================

describe("TokenBucket", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-02T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("capacity=10 初始 available=10", () => {
    const bucket = createTokenBucket({ capacity: 10, refillPerSec: 1 });
    expect(bucket.available()).toBe(10);
  });

  it("consume() 默认扣 1 个 token", async () => {
    const bucket = createTokenBucket({ capacity: 5, refillPerSec: 1 });
    await bucket.consume();
    expect(bucket.available()).toBe(4);
  });

  it("consume(2) 一次扣 2 个 token", async () => {
    const bucket = createTokenBucket({ capacity: 10, refillPerSec: 1 });
    await bucket.consume(2);
    expect(bucket.available()).toBe(8);
  });

  it("连续 consume 把桶耗光后,available 接近 0", async () => {
    const bucket = createTokenBucket({ capacity: 3, refillPerSec: 0.001 }); // 几乎不补
    await bucket.consume();
    await bucket.consume();
    await bucket.consume();
    expect(bucket.available()).toBeLessThan(1);
  });

  it("refillPerSec=1 + advance 1s → available 增加 ~1", async () => {
    const bucket = createTokenBucket({ capacity: 10, refillPerSec: 1 });
    await bucket.consume(5); // 剩 5
    expect(bucket.available()).toBeCloseTo(5, 5);
    vi.advanceTimersByTime(1000); // 推进 1 秒,refill +1
    expect(bucket.available()).toBeCloseTo(6, 5);
    vi.advanceTimersByTime(2000);
    expect(bucket.available()).toBeCloseTo(8, 5);
  });

  it("refill 不超过 capacity(满桶不溢出)", async () => {
    const bucket = createTokenBucket({ capacity: 3, refillPerSec: 10 });
    vi.advanceTimersByTime(60_000); // 远超补满所需
    expect(bucket.available()).toBe(3);
  });

  it("maxWaitMs=100 + 桶空 → throw RateLimitTimeoutError", async () => {
    const bucket = createTokenBucket({ capacity: 1, refillPerSec: 0.0001, maxWaitMs: 100 });
    await bucket.consume(); // 拿掉唯一一个
    // 先挂个 catch 避免 fake timer advance 触发的 reject 在 await 之前算 unhandled
    const p = bucket.consume().catch((e) => e);
    await vi.advanceTimersByTimeAsync(150);
    const err = await p;
    expect(err).toBeInstanceOf(RateLimitTimeoutError);
  });

  it("RateLimitTimeoutError 携带 waitedMs / maxWaitMs / code", async () => {
    const bucket = createTokenBucket({ capacity: 1, refillPerSec: 0.0001, maxWaitMs: 50 });
    await bucket.consume();
    const p = bucket.consume().catch((e) => e);
    await vi.advanceTimersByTimeAsync(80);
    const err = (await p) as RateLimitTimeoutError;
    expect(err).toBeInstanceOf(RateLimitTimeoutError);
    expect(err.code).toBe("RATE_LIMIT_TIMEOUT");
    expect(err.maxWaitMs).toBe(50);
    expect(err.waitedMs).toBeGreaterThanOrEqual(50);
  });

  it("consume(n) 超过 capacity → 立即超时(不傻等)", async () => {
    const bucket = createTokenBucket({ capacity: 5, refillPerSec: 1, maxWaitMs: 10_000 });
    await expect(bucket.consume(10)).rejects.toBeInstanceOf(RateLimitTimeoutError);
  });

  it("consume(0) / 负数 当 noop,不动 token", async () => {
    const bucket = createTokenBucket({ capacity: 5, refillPerSec: 1 });
    await bucket.consume(0);
    await bucket.consume(-3);
    expect(bucket.available()).toBe(5);
  });

  it("等待中的 consume 在 refill 后被唤醒并成功", async () => {
    const bucket = createTokenBucket({ capacity: 1, refillPerSec: 10, maxWaitMs: 5000 });
    await bucket.consume(); // 桶空
    const p = bucket.consume();
    // 100ms 后能补 1 个 token
    await vi.advanceTimersByTimeAsync(200);
    await expect(p).resolves.toBeUndefined();
  });

  it("多 consumer 排队:所有人最终都能拿到 token", async () => {
    const bucket = createTokenBucket({ capacity: 2, refillPerSec: 5, maxWaitMs: 10_000 });
    const results: number[] = [];
    const ps = [0, 1, 2, 3, 4].map((i) =>
      bucket.consume().then(() => results.push(i)),
    );
    // 推进足够时间补满需要 (5-2)/5 = 0.6s,加点裕量
    await vi.advanceTimersByTimeAsync(2000);
    await Promise.all(ps);
    expect(results.length).toBe(5);
  });

  it("invalid opts:capacity<=0 / refillPerSec<=0 抛错", () => {
    expect(() => createTokenBucket({ capacity: 0, refillPerSec: 1 })).toThrow();
    expect(() => createTokenBucket({ capacity: 5, refillPerSec: 0 })).toThrow();
    expect(() => createTokenBucket({ capacity: -1, refillPerSec: 1 })).toThrow();
  });
});

// ============================================================
// User daily quota
// ============================================================

describe("checkUserDailyQuota", () => {
  beforeEach(() => {
    mockFindUnique.mockReset();
    mockCount.mockReset();
    txExecuteRaw.mockReset();
    txExecuteRaw.mockResolvedValue(undefined);
  });

  it("user.daily_quota=null → 用 DEFAULT_DAILY_QUOTA(默认 100)", async () => {
    mockFindUnique.mockResolvedValue({ daily_quota: null });
    mockCount.mockResolvedValue(0);
    const r = await checkUserDailyQuota("u1");
    expect(r.limit).toBe(_internals.DEFAULT_DAILY_QUOTA);
    expect(r.allowed).toBe(true);
  });

  it("今日已用 50 / 限 100 → allowed=true, used=50, limit=100", async () => {
    mockFindUnique.mockResolvedValue({ daily_quota: 100 });
    mockCount.mockResolvedValue(50);
    const r = await checkUserDailyQuota("u1");
    expect(r.allowed).toBe(true);
    expect(r.used).toBe(50);
    expect(r.limit).toBe(100);
  });

  it("今日已用 100 / 限 100 → allowed=false", async () => {
    mockFindUnique.mockResolvedValue({ daily_quota: 100 });
    mockCount.mockResolvedValue(100);
    const r = await checkUserDailyQuota("u1");
    expect(r.allowed).toBe(false);
    expect(r.used).toBe(100);
    expect(r.limit).toBe(100);
  });

  it("用户 daily_quota override:limit=3,用 2 仍可,用 3 不可", async () => {
    mockFindUnique.mockResolvedValue({ daily_quota: 3 });
    mockCount.mockResolvedValueOnce(2);
    expect((await checkUserDailyQuota("u1")).allowed).toBe(true);
    mockCount.mockResolvedValueOnce(3);
    expect((await checkUserDailyQuota("u1")).allowed).toBe(false);
  });

  it("resetAt 是明天的 UTC 0:00(精确)", async () => {
    mockFindUnique.mockResolvedValue({ daily_quota: 100 });
    mockCount.mockResolvedValue(0);
    const before = new Date();
    const r = await checkUserDailyQuota("u1");
    // 明天 UTC 0:00 在 [now, now+24h+1ms) 之间
    expect(r.resetAt.getUTCHours()).toBe(0);
    expect(r.resetAt.getUTCMinutes()).toBe(0);
    expect(r.resetAt.getUTCSeconds()).toBe(0);
    expect(r.resetAt.getUTCMilliseconds()).toBe(0);
    expect(r.resetAt.getTime()).toBeGreaterThan(before.getTime());
    expect(r.resetAt.getTime()).toBeLessThanOrEqual(before.getTime() + 24 * 60 * 60 * 1000 + 100);
  });

  it("count 查询带正确 where:user_id + file.uploaded_at >= todayUtcStart", async () => {
    mockFindUnique.mockResolvedValue({ daily_quota: 50 });
    mockCount.mockResolvedValue(0);
    await checkUserDailyQuota("user-xyz");
    expect(mockCount).toHaveBeenCalledTimes(1);
    const arg = mockCount.mock.calls[0][0];
    expect(arg.where.user_id).toBe("user-xyz");
    const startUsed = arg.where.file.uploaded_at.gte as Date;
    expect(startUsed).toBeInstanceOf(Date);
    // UTC 0:00
    expect(startUsed.getUTCHours()).toBe(0);
    expect(startUsed.getUTCMinutes()).toBe(0);
    expect(startUsed.getUTCSeconds()).toBe(0);
  });

  it("跨日:计数器靠 file.uploaded_at >= todayUtcStart,昨日 100 次今日为 0(由 prisma 过滤,本测试只验 where 语义)", async () => {
    // 模拟 prisma 过滤后只剩今日的 → 0
    mockFindUnique.mockResolvedValue({ daily_quota: 100 });
    mockCount.mockResolvedValue(0);
    const r = await checkUserDailyQuota("u1");
    expect(r.used).toBe(0);
    expect(r.allowed).toBe(true);
  });

  it("user 不存在 → allowed=false, limit=0", async () => {
    mockFindUnique.mockResolvedValue(null);
    const r = await checkUserDailyQuota("ghost");
    expect(r.allowed).toBe(false);
    expect(r.limit).toBe(0);
    // count 不应该被调用(短路)
    expect(mockCount).not.toHaveBeenCalled();
  });
});
