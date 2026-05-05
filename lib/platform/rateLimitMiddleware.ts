/**
 * lib/platform/rateLimitMiddleware.ts
 *
 * Fixed-window 进程内速率限制器（#23 API 速率限制，P1）。
 *
 * 设计说明
 * --------
 * - 进程内 Map<key, { count, windowStart }>，零外部依赖。
 * - 单 docker 单进程部署足够；多副本场景各自独立计数（可接受，文档已标注）。
 * - LRU 淘汰：Map 按插入顺序排列，超过 MAX_ENTRIES 时删除最旧条目防内存泄漏。
 * - 时间用 Date.now()，单测可 vi.useFakeTimers 控制。
 *
 * 用法
 * ----
 * ```ts
 * const { allowed, resetMs } = checkRateLimit({
 *   key: "register:" + ip,
 *   max: 5,
 *   windowMs: 60_000,
 * });
 * if (!allowed) return 429;
 * ```
 */

export type RateLimitOptions = {
  /** 限流维度标识，e.g. "register:" + ip、"login:" + email */
  key: string;
  /** 窗口内允许的最大请求数 */
  max: number;
  /** 窗口长度（毫秒） */
  windowMs: number;
};

export type RateLimitResult = {
  /** 是否允许本次请求 */
  allowed: boolean;
  /** 距窗口重置还有多少毫秒（超限时 > 0，未超限时为 0 或剩余时长） */
  resetMs: number;
};

interface WindowEntry {
  count: number;
  windowStart: number;
}

/** LRU 上限：超过此数量时淘汰最旧 key，防进程内存无限增长 */
const MAX_ENTRIES = 10_000;

// 进程级单例 Map（模块作用域）
const store = new Map<string, WindowEntry>();

/**
 * 检查并计数一次请求。
 *
 * 算法：Fixed Window
 * 1. 若 key 不存在，或当前时间超过 windowStart + windowMs → 开新窗口（count=1）。
 * 2. 否则 count++。
 * 3. count <= max → allowed=true；否则 allowed=false。
 * 4. resetMs = windowStart + windowMs - now（剩余窗口时间）。
 */
export function checkRateLimit(opts: RateLimitOptions): RateLimitResult {
  const { key, max, windowMs } = opts;
  const now = Date.now();

  const entry = store.get(key);
  let windowStart: number;
  let count: number;

  if (!entry || now >= entry.windowStart + windowMs) {
    // 新窗口
    windowStart = now;
    count = 1;
  } else {
    windowStart = entry.windowStart;
    count = entry.count + 1;
  }

  // 更新 store（先删后插以刷新 insertion order，实现 LRU）
  store.delete(key);
  store.set(key, { count, windowStart });

  // LRU 淘汰：超过上限时删掉迭代器第一个（最旧）条目
  if (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest !== undefined) {
      store.delete(oldest);
    }
  }

  const resetMs = Math.max(0, windowStart + windowMs - now);
  const allowed = count <= max;

  return { allowed, resetMs };
}

/** 测试专用：清空内部 store（避免用例间状态污染） */
export function _clearStore(): void {
  store.clear();
}

/** 测试专用：暴露 store 大小（验证 LRU 淘汰） */
export function _storeSize(): number {
  return store.size;
}
