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
import * as casesMineModel from "./casesMineRouteModel";

export async function GET(req: Request): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(casesMineModel.buildCasesMineUnauthorizedBody(), { status: 401 });
  }
  const userId = session.user.id;

  const url = new URL(req.url);
  const query = casesMineModel.parseCasesMineQuery(url);

  // 找属于当前用户的 run 关联的 case
  const cases = await db.projectCase.findMany({
    where: casesMineModel.buildCasesMineWhere(userId, query.cursorDate),
    orderBy: { created_at: "desc" },
    take: casesMineModel.buildCasesMineTake(query.limit),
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
    casesMineModel.buildCasesMineResponseBody(cases, query.limit),
    { status: 200, headers: casesMineModel.buildCasesMineCacheHeaders() },
  );
}
