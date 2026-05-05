/**
 * lib/platform/rateLimitMiddleware.test.ts
 *
 * 覆盖 checkRateLimit 的核心场景：
 *   - 前 N 次 allowed=true
 *   - 第 N+1 次 allowed=false + resetMs > 0
 *   - 窗口过期后恢复（新窗口第 1 次 allowed=true）
 *   - 不同 key 相互独立，不互相干扰
 *   - LRU 淘汰：超过 MAX_ENTRIES 后不会无限增长
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { checkRateLimit, _clearStore, _storeSize } from "./rateLimitMiddleware";

describe("checkRateLimit", () => {
  beforeEach(() => {
    _clearStore();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-05T10:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    _clearStore();
  });

  // ── 基本限流行为 ────────────────────────────────────────────

  it("前 N 次（max=5）请求均 allowed=true", () => {
    for (let i = 1; i <= 5; i++) {
      const r = checkRateLimit({ key: "test:ip1", max: 5, windowMs: 60_000 });
      expect(r.allowed).toBe(true);
    }
  });

  it("第 N+1 次 allowed=false，resetMs > 0", () => {
    const opts = { key: "test:ip2", max: 3, windowMs: 60_000 };
    checkRateLimit(opts);
    checkRateLimit(opts);
    checkRateLimit(opts); // 第 3 次，刚好触边
    const r = checkRateLimit(opts); // 第 4 次，超限
    expect(r.allowed).toBe(false);
    expect(r.resetMs).toBeGreaterThan(0);
  });

  it("超限后 resetMs 近似等于窗口剩余时间", () => {
    const opts = { key: "test:ip3", max: 1, windowMs: 60_000 };
    checkRateLimit(opts); // 第 1 次，allowed
    const r = checkRateLimit(opts); // 第 2 次，超限
    expect(r.allowed).toBe(false);
    // 窗口刚开始，resetMs 应接近 60_000ms（允许几毫秒误差）
    expect(r.resetMs).toBeGreaterThan(59_000);
    expect(r.resetMs).toBeLessThanOrEqual(60_000);
  });

  // ── 窗口过期后恢复 ───────────────────────────────────────────

  it("等过窗口后再请求，allowed=true（新窗口重置计数）", () => {
    const opts = { key: "test:ip4", max: 2, windowMs: 60_000 };
    checkRateLimit(opts);
    checkRateLimit(opts);
    const blocked = checkRateLimit(opts);
    expect(blocked.allowed).toBe(false);

    // 前进 61 秒，窗口已过期
    vi.advanceTimersByTime(61_000);

    const recovered = checkRateLimit(opts);
    expect(recovered.allowed).toBe(true);
  });

  it("窗口过期后计数重置为 1，可继续累计 max 次", () => {
    const opts = { key: "test:ip5", max: 3, windowMs: 30_000 };
    // 耗尽当前窗口
    for (let i = 0; i < 4; i++) checkRateLimit(opts);

    vi.advanceTimersByTime(31_000); // 过期

    // 新窗口前 3 次全部 allowed
    for (let i = 1; i <= 3; i++) {
      expect(checkRateLimit(opts).allowed).toBe(true);
    }
    // 第 4 次超限
    expect(checkRateLimit(opts).allowed).toBe(false);
  });

  // ── 不同 key 相互独立 ────────────────────────────────────────

  it("不同 key 互不干扰：keyA 超限不影响 keyB", () => {
    const optsA = { key: "register:1.1.1.1", max: 2, windowMs: 60_000 };
    const optsB = { key: "register:2.2.2.2", max: 2, windowMs: 60_000 };

    checkRateLimit(optsA);
    checkRateLimit(optsA);
    const blockedA = checkRateLimit(optsA); // keyA 超限
    expect(blockedA.allowed).toBe(false);

    // keyB 完全独立，首次请求 allowed
    const firstB = checkRateLimit(optsB);
    expect(firstB.allowed).toBe(true);
  });

  it("相同 key 不同 windowMs 的调用共享 store（key 相同即同一条目）", () => {
    // 同一 key 在同一窗口内计数共享
    checkRateLimit({ key: "shared:key", max: 5, windowMs: 60_000 });
    checkRateLimit({ key: "shared:key", max: 5, windowMs: 60_000 });
    const r = checkRateLimit({ key: "shared:key", max: 2, windowMs: 60_000 });
    // 此时 count=3，max=2 → blocked
    expect(r.allowed).toBe(false);
  });

  // ── LRU 淘汰 ────────────────────────────────────────────────

  it("插入超过 MAX_ENTRIES(10000) 条记录后，store 大小不超过 10000", () => {
    for (let i = 0; i < 10_001; i++) {
      checkRateLimit({ key: `lru:key:${i}`, max: 10, windowMs: 60_000 });
    }
    expect(_storeSize()).toBeLessThanOrEqual(10_000);
  });

  // ── resetMs 语义 ─────────────────────────────────────────────

  it("allowed=true 时 resetMs 也是正值（剩余窗口时间）", () => {
    const r = checkRateLimit({ key: "test:reset", max: 5, windowMs: 60_000 });
    expect(r.allowed).toBe(true);
    // 窗口刚开始，resetMs 接近 60_000
    expect(r.resetMs).toBeGreaterThan(0);
    expect(r.resetMs).toBeLessThanOrEqual(60_000);
  });
});
