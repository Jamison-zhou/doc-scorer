/**
 * GET /api/admin/runlogs/stats —— 30 天聚合统计 (运行日志 collapsible 头)
 *
 * 拉到 RunLogsTable 后异步替换 placeholder。SSR 不再阻塞 stats 计算。
 * cache 60s。
 */

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildRunlogsStatsBody,
  getRunlogsStatsSince,
  statsCacheHeaders,
} from "../runlogsRouteModel";

export const revalidate = 60;

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:runlogs");
  if (!a.ok) return a.response;

  const since = getRunlogsStatsSince(30);
  const [total, completedRuns, failed, llmAgg] = await Promise.all([
    db.detectionRun.count({ where: { started_at: { gte: since } } }),
    db.detectionRun.findMany({
      where: { status: "completed", started_at: { gte: since }, completed_at: { not: null } },
      select: { started_at: true, completed_at: true },
    }),
    db.detectionRun.count({ where: { status: "failed", started_at: { gte: since } } }),
    db.lLMCallTrace.aggregate({
      where: { called_at: { gte: since } },
      _sum: { tokens_input: true, tokens_output: true },
    }),
  ]);

  return NextResponse.json(
    buildRunlogsStatsBody({
      total,
      failed,
      completedRuns,
      tokenSums: llmAgg._sum,
    }),
    { headers: statsCacheHeaders },
  );
}
