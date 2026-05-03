/**
 * /admin/runlogs —— P-3 运行日志列表 (Server Component, P4 Phase 2)
 *
 * 设计基线:Claude design handoff 的 P-3。
 * 顶部 collapsible 30 天统计 + filter-bar + 表格。
 *
 * 性能优化 (Phase 2 后):
 *   - SSR 仅拉表格行 (最近 50 条) → 第一屏快
 *   - 30 天聚合统计 (P50/P95/P99/total/failRate/llm tokens) 由
 *     RunLogsTable 通过 SWR 拉 /api/admin/runlogs/stats (60s cache)
 *   - revalidate 30s (操作敏感度低)
 */

import { db } from "@/lib/platform/db";
import { RunLogsTable } from "@/components/admin/RunLogsTable";

export const revalidate = 30;

export default async function RunLogsPage() {
  // 拉最近 50 条 + 关联 user + file (够 1 屏 + 滚动)
  const runs = await db.detectionRun.findMany({
    orderBy: { started_at: "desc" },
    take: 50,
    include: {
      user: { select: { id: true, name: true, email: true } },
      file: { select: { id: true, filename: true } },
    },
  });

  // 序列化(Date → string)给 client
  const initial = runs.map((r) => ({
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
  }));

  return <RunLogsTable initial={initial} />;
}
