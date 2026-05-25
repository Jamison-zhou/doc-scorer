/**
 * GET /api/me —— 返回当前用户基本信息 + 今日配额
 *
 * Response:
 *   {
 *     id, name, email, role,
 *     quota: { used, limit, remaining, resetAt }
 *   }
 */

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/platform/auth";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";
import { quotaRemainingValue } from "@/lib/platform/quotaDisplay";
import { db } from "@/lib/platform/db";

export async function GET(): Promise<Response> {
  const a = await requireUser();
  if (!a.ok) return a.response;

  const userId = a.session.user.id;
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const [user, quota, rawPatterns] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true },
    }),
    checkUserDailyQuota(userId),
    db.userPattern.findMany({
      where: { user_id: userId },
      orderBy: { hit_count: "desc" },
      take: 5,
      select: {
        category: true,
        hit_count: true,
        last_30d_count: true,
        prev_30d_count: true,
      },
    }),
  ]);

  if (!user) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const patterns = rawPatterns.map((p: { category: string; hit_count: number; last_30d_count: number; prev_30d_count: number }) => ({
    category: p.category,
    hit_count: p.hit_count,
    last_30d_count: p.last_30d_count,
    prev_30d_count: p.prev_30d_count,
    // 趋势: (last - prev) / max(prev, 1) * 100,保留整数
    trend: Math.round(
      ((p.last_30d_count - p.prev_30d_count) / Math.max(p.prev_30d_count, 1)) * 100,
    ),
  }));

  return NextResponse.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    quota: {
      used: quota.used,
      limit: Number.isFinite(quota.limit) ? quota.limit : null,
      remaining: quotaRemainingValue(quota.used, quota.limit),
      resetAt: quota.resetAt.toISOString(),
    },
    patterns,
  });
}
