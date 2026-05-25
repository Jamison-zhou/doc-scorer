/**
 * GET /api/admin/runlogs/export — 导出 detection run CSV (P5)
 * 上限 5000 条,按 started_at desc;支持与列表相同的筛选参数。
 */

import { type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { parseRunlogsListParams, buildRunlogsWhere } from "@/lib/platform/runlogsQuery";

const MAX = 5000;

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // CSV 公式注入防护：字段开头若是 Excel 公式触发字符，前面加单引号
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:runlog_export");
  if (!a.ok) return a.response;

  const params = parseRunlogsListParams(new URL(req.url));
  const where = buildRunlogsWhere(params);

  const items = await db.detectionRun.findMany({
    where,
    orderBy: { started_at: "desc" },
    take: MAX,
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

  const headers = [
    "run_id", "status", "started_at", "completed_at", "elapsed_s",
    "filename", "file_kb", "user", "total_issues", "high", "mid", "low",
    "llm_calls", "tokens_in", "tokens_out", "error",
  ];
  const lines = [headers.join(",")];
  for (const r of items) {
    const elapsedS =
      r.started_at && r.completed_at
        ? ((r.completed_at.getTime() - r.started_at.getTime()) / 1000).toFixed(1)
        : "";
    lines.push([
      r.id, r.status,
      r.started_at?.toISOString() ?? "",
      r.completed_at?.toISOString() ?? "",
      elapsedS,
      r.file?.filename ?? "",
      r.file ? Math.round(r.file.size / 1024) : "",
      r.user ? r.user.name + (r.user.email ? `<${r.user.email}>` : "") : "",
      r.total_issues, r.high_count, r.mid_count, r.low_count,
      r.llm_calls, r.total_tokens_input, r.total_tokens_output,
      r.error_message,
    ].map(csvEscape).join(","));
  }
  const csv = "﻿" + lines.join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="runlogs-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
