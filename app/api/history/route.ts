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
import { historyRunSelect, mapRunToHistoryRun } from "@/lib/platform/historyMapper";

export async function GET(req: Request): Promise<Response> {
  const a = await requireUser();
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const rawLimit = url.searchParams.get("limit");
  let limit = 100;
  if (rawLimit !== null && rawLimit !== "") {
    const n = Number.parseInt(rawLimit, 10);
    if (!Number.isFinite(n) || n < 1) {
      return NextResponse.json(
        { error: "INVALID_INPUT", message: "limit 必须是正整数" },
        { status: 400 },
      );
    }
    limit = Math.min(n, 100);
  }

  const runs = await db.detectionRun.findMany({
    where: { user_id: a.session.user.id, file: { deleted_at: null } },
    orderBy: { file: { uploaded_at: "desc" } },
    take: limit,
    select: historyRunSelect,
  });

  const out = runs.map(mapRunToHistoryRun);

  return NextResponse.json({ runs: out }, { headers: { "Cache-Control": "no-store" } });
}
