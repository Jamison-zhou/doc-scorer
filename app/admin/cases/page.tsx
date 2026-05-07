/**
 * /admin/cases —— P5 Phase A 项目案例库列表
 *
 * Server Component:auth → SSR 拉首屏数据 → 交给 CaseList(Client) 接管 SWR
 *
 * 数据策略:首屏拉前 20 条 + 4 个 outcome 计数,SWR 在客户端 mutate
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { CaseList, type CaseRow, type OutcomeCounts } from "@/components/admin/CaseList";

export const dynamic = "force-dynamic";
export const revalidate = 10;

export default async function AdminCasesPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:cases")) redirect("/");

  // 默认只拉 archived_at IS NULL 的数据
  const [rows, byOutcome, total, archivedTotal] = await Promise.all([
    db.projectCase.findMany({
      where: { archived_at: null },
      orderBy: { created_at: "desc" },
      take: 20,
      select: {
        id: true,
        title: true,
        client_name: true,
        industry_tag: true,
        outcome: true,
        source: true,
        created_at: true,
        updated_at: true,
        last_accessed_at: true,
        archived_at: true,
        solution_id: true,
        requirement_run_id: true,
        reviewer: { select: { id: true, name: true, email: true } },
        owner: { select: { id: true, name: true, email: true } },
        standard_module: { select: { id: true, name: true } },
      },
    }),
    db.projectCase.groupBy({ by: ["outcome"], where: { archived_at: null }, _count: { _all: true } }),
    db.projectCase.count({ where: { archived_at: null } }),
    db.projectCase.count({ where: { archived_at: { not: null } } }),
  ]);

  const counts: OutcomeCounts = { all: total, draft: 0, standard: 0, custom: 0, failed: 0 };
  for (const r of byOutcome) counts[r.outcome] = r._count._all;

  const initial: CaseRow[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    client_name: r.client_name,
    industry_tag: r.industry_tag,
    outcome: r.outcome,
    source: r.source,
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString(),
    last_accessed_at: r.last_accessed_at?.toISOString() ?? null,
    archived_at: r.archived_at?.toISOString() ?? null,
    has_solution: r.solution_id !== null,
    has_run: r.requirement_run_id !== null,
    reviewer: r.reviewer,
    owner: r.owner,
    standard_module: r.standard_module ?? null,
  }));

  return <CaseList initial={initial} initialTotal={total} counts={counts} initialArchivedTotal={archivedTotal} />;
}
