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
 * Query: ?limit=N (1~100, 默认 50)
 *
 * 响应:
 *   { items: [{ caseId, runId, title, outcome, hasSolution, createdAt }] }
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
  const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 50;

  // 找属于当前用户的 run 关联的 case
  const cases = await db.projectCase.findMany({
    where: { requirement_run: { user_id: userId } },
    orderBy: { created_at: "desc" },
    take: limit,
    select: {
      id: true,
      title: true,
      outcome: true,
      solution_id: true,
      created_at: true,
      requirement_run_id: true,
    },
  });

  return NextResponse.json(
    {
      items: cases.map((c) => ({
        caseId: c.id,
        runId: c.requirement_run_id,
        title: c.title,
        outcome: c.outcome,
        hasSolution: c.solution_id !== null,
        createdAt: c.created_at.toISOString(),
      })),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
