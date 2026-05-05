/**
 * GET /api/admin/runlogs/stats —— 30 天聚合统计 (运行日志 collapsible 头)
 *
 * 拉到 RunLogsTable 后异步替换 placeholder。SSR 不再阻塞 stats 计算。
 * cache 60s。
 */

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

export const revalidate = 60;

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:runlogs");
  if (!a.ok) return a.response;

  const since = new Date(Date.now() - 30 * 86_400_000);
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

  const elapsed = completedRuns
    .map((r) => r.completed_at!.getTime() - r.started_at!.getTime())
    .sort((a, b) => a - b);
  const pct = (p: number) => (elapsed.length === 0 ? 0 : elapsed[Math.floor(elapsed.length * p)] ?? 0);

  return NextResponse.json({
    total,
    p50: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    failRate: total > 0 ? (failed / total) * 100 : 0,
    providers:
      (llmAgg._sum.tokens_input ?? 0) + (llmAgg._sum.tokens_output ?? 0) > 0
        ? [{ name: "all", tIn: llmAgg._sum.tokens_input ?? 0, tOut: llmAgg._sum.tokens_output ?? 0 }]
        : [],
  }, {
    headers: { "Cache-Control": "private, max-age=60" },
  });
}
