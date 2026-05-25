/**
 * /admin/runlogs —— P-3 运行日志列表 (Server Component, P4 Phase 2)
 *
 * SSR 拉第一页 (20 条) + total/counts; 筛选与翻页由 RunLogsTable SWR 拉 /api/admin/runlogs。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import { RunLogsTable } from "@/components/admin/RunLogsTable";
import type { Session } from "next-auth";
import { buildRunlogsWhere, countRunlogsByStatus } from "@/lib/platform/runlogsQuery";

export const revalidate = 30;

const PAGE_SIZE = 20;

export default async function RunLogsPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:runlogs")) redirect("/");

  const baseWhere = buildRunlogsWhere(
    { status: "all", userId: "all", q: "", dateFrom: null, dateTo: null },
    { includeStatus: false },
  );

  const [runs, total, counts] = await Promise.all([
    db.detectionRun.findMany({
      orderBy: { started_at: "desc" },
      take: PAGE_SIZE,
      include: {
        user: { select: { id: true, name: true, email: true } },
        file: { select: { id: true, filename: true } },
      },
    }),
    db.detectionRun.count(),
    countRunlogsByStatus(baseWhere, (args) => db.detectionRun.count(args)),
  ]);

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
    version_number: r.version_number,
    verification_report: r.verification_report ? true : false,
    score: r.score,
    grade: r.grade,
  }));

  return (
    <RunLogsTable initial={initial} initialTotal={total} initialCounts={counts} />
  );
}
