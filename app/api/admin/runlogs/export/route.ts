/**
 * GET /api/admin/runlogs/export — 导出 detection run CSV (P5)
 * 上限 5000 条,按 started_at desc;支持与列表相同的筛选参数。
 */

import { type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { parseRunlogsListParams, buildRunlogsWhere } from "@/lib/platform/runlogsQuery";
import {
  RUNLOG_EXPORT_MAX,
  buildRunlogsCsv,
  buildRunlogsExportHeaders,
} from "../runlogsRouteModel";

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:runlog_export");
  if (!a.ok) return a.response;

  const params = parseRunlogsListParams(new URL(req.url));
  const where = buildRunlogsWhere(params);

  const items = await db.detectionRun.findMany({
    where,
    orderBy: { started_at: "desc" },
    take: RUNLOG_EXPORT_MAX,
    select: {
      id: true,
      status: true,
      started_at: true,
      completed_at: true,
      total_issues: true,
      high_count: true,
      mid_count: true,
      low_count: true,
      llm_calls: true,
      total_tokens_input: true,
      total_tokens_output: true,
      error_message: true,
      file: { select: { filename: true, size: true } },
      user: { select: { email: true, name: true } },
    },
  });

  const csv = buildRunlogsCsv(items);
  return new Response(csv, {
    headers: buildRunlogsExportHeaders(),
  });
}
