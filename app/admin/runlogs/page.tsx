/**
 * /admin/runlogs —— P-3 运行日志列表 (Server Component, P4 Phase 2)
 *
 * 设计基线:Claude design handoff 的 P-3。
 * 顶部 collapsible 30 天统计 + filter-bar(搜索 + user select + status chip) + 表格。
 *
 * 数据来源:DetectionRun + 关联 user / file。
 * 默认列出最近 100 条(按 started_at desc),前端再 filter / search。
 * 大数据量切换分页留给后续优化。
 */

import { db } from "@/lib/platform/db";
import { RunLogsTable } from "@/components/admin/RunLogsTable";

export const dynamic = "force-dynamic";

export default async function RunLogsPage() {
  // 拉最近 100 条 + 关联 user + file
  const runs = await db.detectionRun.findMany({
    orderBy: { started_at: "desc" },
    take: 100,
    include: {
      user: { select: { id: true, name: true, email: true } },
      file: { select: { id: true, filename: true } },
    },
  });

  // 30 天统计 (展示在顶部 collapsible)
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [total30d, completedRuns30d, failed30d, llmAgg] = await Promise.all([
    db.detectionRun.count({ where: { started_at: { gte: since } } }),
    db.detectionRun.findMany({
      where: { status: "completed", started_at: { gte: since }, completed_at: { not: null } },
      select: { started_at: true, completed_at: true, total_tokens_input: true, total_tokens_output: true },
    }),
    db.detectionRun.count({ where: { status: "failed", started_at: { gte: since } } }),
    db.lLMCallTrace.aggregate({
      where: { called_at: { gte: since } },
      _sum: { tokens_input: true, tokens_output: true },
    }),
  ]);

  const elapsed = completedRuns30d
    .map((r) => r.completed_at!.getTime() - r.started_at!.getTime())
    .sort((a, b) => a - b);
  const pct = (p: number) => (elapsed.length === 0 ? 0 : elapsed[Math.floor(elapsed.length * p)] ?? 0);
  const stats = {
    total: total30d,
    p50: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    failRate: total30d > 0 ? (failed30d / total30d) * 100 : 0,
    // LLMCallTrace 暂无 provider 字段 (P-6 LLM 配置完后补);先合并所有
    providers:
      (llmAgg._sum.tokens_input ?? 0) + (llmAgg._sum.tokens_output ?? 0) > 0
        ? [{
            name: "all",
            tIn: llmAgg._sum.tokens_input ?? 0,
            tOut: llmAgg._sum.tokens_output ?? 0,
          }]
        : [],
  };

  // 序列化(Date → string,Decimal → number)给 client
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

  return <RunLogsTable initial={initial} stats={stats} />;
}
