/**
 * GET /api/history —— 业务端"我的历史"列表 (用户专属)
 *
 * HistoryList client component 用 SWR 拉,删除后 mutate 重拉。
 * 过滤 file.deleted_at != null (软删的不显示)。
 *
 * Query: ?limit=10|100 (默认 100, max 100)
 */

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import {
  buildHistoryNoStoreHeaders,
  buildHistoryQuery,
  buildHistoryRunsBody,
  parseHistoryLimitParam,
} from "./historyRouteModel";

export async function GET(req: Request): Promise<Response> {
  const a = await requireUser();
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const parsedLimit = parseHistoryLimitParam(url.searchParams.get("limit"));
  if (!parsedLimit.ok) {
    return NextResponse.json(parsedLimit.body, { status: parsedLimit.status });
  }

  const runs = await db.detectionRun.findMany(
    buildHistoryQuery(a.session.user.id, parsedLimit.limit),
  );

  return NextResponse.json(buildHistoryRunsBody(runs), { headers: buildHistoryNoStoreHeaders() });
}
