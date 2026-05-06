/**
 * GET /api/cases/mine — 当前用户的 case 列表
 *
 * P5 Phase A · Task 4
 *
 * 鉴权:登录任意角色。
 * 返回该用户作为"需求归档来源"的所有 case (按 case 关联到的 run.user_id 反向找)。
 *
 * 用途:业务端"我的历史"页给每条 run 加 case 状态 chip(N+1 太重,改这里一次拿出来)。
 *
 * Query:
 *   ?limit=N        (1~50, 默认 20) — #21 默认从 50 改为 20
 *   ?cursor=<ISO>   (created_at cursor pagination)
 *
 * 响应:
 *   { items: [{ caseId, runId, title, outcome, hasSolution, createdAt }], hasMore: boolean, nextCursor?: string }
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

export async function GET(req: Request): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const userId = session.user.id;

  const url = new URL(req.url);
  const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "20", 10);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 20;
  const cursorParam = url.searchParams.get("cursor");

  // cursor 是 created_at ISO 字符串 → 拉比它更早的记录
  const cursorDate = (() => {
    if (!cursorParam) return null;
    const d = new Date(cursorParam);
    return Number.isNaN(d.getTime()) ? null : d;
  })();

  // 找属于当前用户的 run 关联的 case
  const cases = await db.projectCase.findMany({
    where: {
      requirement_run: { user_id: userId },
      ...(cursorDate ? { created_at: { lt: cursorDate } } : {}),
    },
    orderBy: { created_at: "desc" },
    take: limit + 1,   // 多取 1 条用于判断 hasMore
    select: {
      id: true,
      title: true,
      outcome: true,
      solution_id: true,
      created_at: true,
      requirement_run_id: true,
    },
  });

  const hasMore = cases.length > limit;
  const items = hasMore ? cases.slice(0, limit) : cases;
  const nextCursor = hasMore ? items[items.length - 1].created_at.toISOString() : undefined;

  return NextResponse.json(
    {
      items: items.map((c) => ({
        caseId: c.id,
        runId: c.requirement_run_id,
        title: c.title,
        outcome: c.outcome,
        hasSolution: c.solution_id !== null,
        createdAt: c.created_at.toISOString(),
      })),
      hasMore,
      ...(nextCursor ? { nextCursor } : {}),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
