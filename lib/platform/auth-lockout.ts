/**
 * 失败登录锁定独立模块（P3 Task 3）
 *
 * 业务规则
 * --------
 * - 滑动窗口：只看最近 LOCKOUT_WINDOW_MS（15 分钟）内的 LoginAttempt 行。
 * - 阈值：窗口内 success=false 的次数 ≥ LOCKOUT_THRESHOLD（5）→ 锁定。
 * - 锁定时长：从窗口内**最早**一次失败起算，再持续 LOCKOUT_WINDOW_MS。
 *   这样 5 次失败间隔很短的情况下，锁定时间是完整的 15 分钟，而不是只剩几秒。
 * - 解锁：窗口自然滑过即可，无需手动 clear（LoginAttempt 是审计表，永不删除）。
 * - 邮箱大小写不敏感：统一 toLowerCase() 后比较和存储，调用方原样传入即可。
 *
 * 模块定位
 * --------
 * lib/platform/，纯业务规则，无 HTTP 依赖。仅依赖 lib/platform/db。
 * 消费方：Task 4 NextAuth Credentials Provider 的 authorize() 回调。
 */

import { db } from "./db";

/** 锁定阈值：窗口内失败次数 ≥ 此值时触发锁定 */
export const LOCKOUT_THRESHOLD = 5;

/** 滑动窗口长度，同时也是锁定时长（毫秒） */
export const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

/**
 * 检查 email 当前是否被锁。
 * @returns 剩余锁定毫秒数；0 表示未锁。
 *
 * 测试时可传 nowMs 跳过真实时钟（业务调用方不需要传）。
 */
export async function getLockoutMs(email: string, nowMs: number = Date.now()): Promise<number> {
  const normalizedEmail = email.toLowerCase();
  const windowStart = new Date(nowMs - LOCKOUT_WINDOW_MS);

  // 拉窗口内全部失败行（按时间升序），失败数通常很小
  const failures = await db.loginAttempt.findMany({
    where: {
      email: normalizedEmail,
      success: false,
      attemptedAt: { gte: windowStart },
    },
    orderBy: { attemptedAt: "asc" },
    select: { attemptedAt: true },
  });

  if (failures.length < LOCKOUT_THRESHOLD) return 0;

  // 锁定从最早一次失败起算
  const lockStart = failures[0].attemptedAt.getTime();
  const lockEnd = lockStart + LOCKOUT_WINDOW_MS;
  const remaining = lockEnd - nowMs;
  return remaining > 0 ? remaining : 0;
}

/**
 * 记录一次登录尝试（成功或失败）。
 * 邮箱会被规范化为小写存储；ip 可空。
 */
export async function recordAttempt(args: {
  email: string;
  ip?: string | null;
  success: boolean;
  failureReason?: string | null;
}): Promise<void> {
  await db.loginAttempt.create({
    data: {
      email: args.email.toLowerCase(),
      ip: args.ip ?? null,
      success: args.success,
      failureReason: args.failureReason ?? null,
    },
  });
}
