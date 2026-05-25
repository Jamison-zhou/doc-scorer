/**
 * GET /api/admin/runlogs — 运行日志列表 (服务端分页 + 筛选)
 *
 * query: page, pageSize, status, user, q, dateFrom, dateTo
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  parseRunlogsListParams,
  buildRunlogsWhere,
  countRunlogsByStatus,
} from "@/lib/platform/runlogsQuery";

function serializeRun(r: {
  id: string;
  started_at: Date | null;
  completed_at: Date | null;
  status: string;
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  llm_calls: number | null;
  total_tokens_input: number | null;
  total_tokens_output: number | null;
  error_message: string | null;
  version_number: number | null;
  verification_report: unknown;
  score: number | null;
  grade: string | null;
  user: { id: string; name: string; email: string | null } | null;
  file: { filename: string } | null;
}) {
  return {
    id: r.id,
    started_at: r.started_at?.toISOString() ?? null,
    completed_at: r.completed_at?.toISOString() ?? null,
    user_name: r.user?.name ?? "—",
    user_email: r.user?.email ?? "",
    user_id: r.user?.id ?? "",
    filename: r.file?.filename ?? "(已删)",
    status: r.status,
    high_count: r.high_count,
    mid_count: r.mid_count,
    low_count: r.low_count,
    llm_calls: r.llm_calls,
    tokens_input: r.total_tokens_input,
    tokens_output: r.total_tokens_output,
    error_message: r.error_message,
    version_number: r.version_number,
    verification_report: Boolean(r.verification_report),
    score: r.score,
    grade: r.grade,
  };
}

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:runlogs");
  if (!a.ok) return a.response;

  const params = parseRunlogsListParams(new URL(req.url));
  const baseWhere = buildRunlogsWhere(params, { includeStatus: false });
  const where = buildRunlogsWhere(params);
  const skip = (params.page - 1) * params.pageSize;

  const [items, total, counts] = await Promise.all([
    db.detectionRun.findMany({
      where,
      orderBy: { started_at: "desc" },
      skip,
      take: params.pageSize,
      include: {
        user: { select: { id: true, name: true, email: true } },
        file: { select: { filename: true } },
      },
    }),
    db.detectionRun.count({ where }),
    countRunlogsByStatus(baseWhere, (args) => db.detectionRun.count(args)),
  ]);

  return NextResponse.json({
    items: items.map(serializeRun),
    page: params.page,
    pageSize: params.pageSize,
    total,
    counts,
  });
}
