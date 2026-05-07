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

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import { RunLogsTable } from "@/components/admin/RunLogsTable";
import type { Session } from "next-auth";

export const revalidate = 30;

export default async function RunLogsPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:runlogs")) redirect("/");
  // 拉最近 50 条 + 关联 user + file (够 1 屏 + 滚动)
  const runs = await db.detectionRun.findMany({
    orderBy: { started_at: "desc" },
    take: 50,
    include: {
      user: { select: { id: true, name: true, email: true } },
      file: { select: { id: true, filename: true } },
    },
    // 版本号 / 模式 / 评分字段
    // (select 不能与 include 同用 — 直接访问 r.xxx 即可)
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
    // 版本号 / 模式 / 评分 — 同步主页历史列表角标
    version_number: r.version_number,
    verification_report: r.verification_report ? true : false, // 仅传布尔，不序列化大 JSON
    score: r.score,
    grade: r.grade,
  }));

  return <RunLogsTable initial={initial} />;
}
