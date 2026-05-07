/**
 * /admin/standard-modules —— P5 Phase C "标准系统" 入口
 *
 * Server Component:auth → SSR 拉首屏(已发布模块 + 待审候选)→ 委托 client panel
 *
 * 2 tabs:
 *   - "已发布标准模块" (默认):列表 / 名称 / 版本 / 描述 / promoted_at / [查看 markdown]
 *   - "候选模式":按 reuse_count desc 列表 / 名称 / N/199 频次 / 行业 / [审批 promote] [拒绝]
 *
 * SSR 数据策略:与 cases 一致,首屏直接 db 查,后续切 tab/操作走 client SWR mutate。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { StandardModulesPanel } from "@/components/admin/StandardModulesPanel";
import type {
  CandidateRow,
  ModuleRow,
} from "@/components/admin/StandardModulesPanel";

export const dynamic = "force-dynamic";

export default async function AdminStandardModulesPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:standards")) redirect("/");

  const [modules, candidates, pendingCount] = await Promise.all([
    db.standardModule.findMany({
      orderBy: { usage_count: "desc" },
      take: 100,
      select: {
        id: true,
        name: true,
        version: true,
        description: true,
        is_active: true,
        promoted_at: true,
        promoted_by: true,
        usage_count: true,
        last_used_at: true,
        owner: { select: { id: true, name: true } },
        candidate: { select: { topic: true } },
      },
    }),
    db.patternCandidate.findMany({
      orderBy: { reuse_count: "desc" },
      take: 100,
      select: {
        id: true,
        name: true,
        topic: true,
        reuse_count: true,
        industries: true,
        status: true,
        source_files: true,
        created_at: true,
        promoted_to: true,
      },
    }),
    db.patternCandidate.count({ where: { status: "pending" } }),
  ]);

  const moduleRows: ModuleRow[] = modules.map((m) => ({
    id: m.id,
    name: m.name,
    version: m.version,
    description: m.description,
    is_active: m.is_active,
    promoted_at: m.promoted_at.toISOString(),
    promoted_by: m.promoted_by,
    candidate_topic: m.candidate?.topic ?? null,
    usage_count: m.usage_count,
    last_used_at: m.last_used_at?.toISOString() ?? null,
    owner_name: m.owner?.name ?? null,
  }));

  const candidateRows: CandidateRow[] = candidates.map((c) => ({
    id: c.id,
    name: c.name,
    topic: c.topic,
    reuse_count: c.reuse_count,
    industries: (c.industries as string[] | null) ?? null,
    status: c.status,
    source_files_count: Array.isArray(c.source_files) ? (c.source_files as unknown[]).length : 0,
    created_at: c.created_at.toISOString(),
    promoted_to: c.promoted_to,
  }));

  return (
    <StandardModulesPanel
      initialModules={moduleRows}
      initialCandidates={candidateRows}
      pendingCount={pendingCount}
      activeModuleCount={moduleRows.filter((m) => m.is_active).length}
    />
  );
}
