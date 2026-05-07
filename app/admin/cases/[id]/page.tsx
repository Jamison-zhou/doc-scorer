/**
 * /admin/cases/[id] —— P5 Phase A 案例详情 (Server Component)
 *
 * 拉:case + run(含 detection_report) + solution
 * 委托给 CaseDetail (Client) 渲染 + 处理交互
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect, notFound } from "next/navigation";
import type { Session } from "next-auth";
import { CaseDetail } from "@/components/admin/CaseDetail";

export const dynamic = "force-dynamic";

type RouteCtx = { params: Promise<{ id: string }> };

export default async function AdminCaseDetailPage({ params }: RouteCtx) {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:cases")) redirect("/");

  const { id } = await params;

  // 并行: 拉 case + 更新 last_accessed_at
  const [c] = await Promise.all([
    db.projectCase.findUnique({
      where: { id },
      include: {
        requirement_run: {
          select: {
            id: true,
            status: true,
            completed_at: true,
            high_count: true,
            mid_count: true,
            low_count: true,
            total_issues: true,
            detection_report: true,
            file: { select: { id: true, filename: true, uploaded_at: true } },
            user: { select: { id: true, name: true, email: true } },
          },
        },
        solution: {
          select: {
            id: true,
            title: true,
            body: true,
            source: true,
            created_at: true,
            file: { select: { id: true, filename: true, uploaded_at: true } },
          },
        },
        reviewer: { select: { id: true, name: true, email: true } },
        owner: { select: { id: true, name: true, email: true } },
        standard_module: { select: { id: true, name: true, version: true } },
      },
    }),
    db.projectCase.updateMany({
      where: { id },
      data: { last_accessed_at: new Date() },
    }),
  ]);
  if (!c) notFound();

  // 拉可选 owner 用户列表 (admin / director / pm)
  const ownerCandidates = await db.user.findMany({
    where: { role: { in: ["admin", "director", "pm"] }, is_active: true },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });

  // 单独 select breakdown 字段(避免 default include 把整 case 拉太大)
  const breakdown = await db.projectCase.findUnique({
    where: { id: c.id },
    select: {
      requirements_breakdown: true,
      breakdown_generated_at: true,
      breakdown_generated_by: true,
    },
  });

  const reportProjectName =
    c.requirement_run?.detection_report &&
    typeof c.requirement_run.detection_report === "object" &&
    !Array.isArray(c.requirement_run.detection_report)
      ? (c.requirement_run.detection_report as Record<string, unknown>).project_name
      : null;

  return (
    <CaseDetail
      data={{
        id: c.id,
        title: c.title,
        client_name: c.client_name,
        outcome: c.outcome,
        outcome_note: c.outcome_note,
        manual_requirement: c.manual_requirement,
        source: c.source,
        created_at: c.created_at.toISOString(),
        updated_at: c.updated_at.toISOString(),
        last_accessed_at: c.last_accessed_at?.toISOString() ?? null,
        archived_at: c.archived_at?.toISOString() ?? null,
        owner: c.owner ?? null,
        requirement_run: c.requirement_run
          ? {
              id: c.requirement_run.id,
              status: c.requirement_run.status,
              completed_at: c.requirement_run.completed_at?.toISOString() ?? null,
              high_count: c.requirement_run.high_count,
              mid_count: c.requirement_run.mid_count,
              low_count: c.requirement_run.low_count,
              total_issues: c.requirement_run.total_issues,
              project_name: typeof reportProjectName === "string" ? reportProjectName : null,
              file: c.requirement_run.file
                ? {
                    id: c.requirement_run.file.id,
                    filename: c.requirement_run.file.filename,
                    uploaded_at: c.requirement_run.file.uploaded_at.toISOString(),
                  }
                : null,
              user: c.requirement_run.user,
            }
          : null,
        solution: c.solution
          ? {
              id: c.solution.id,
              title: c.solution.title,
              body: c.solution.body,
              source: c.solution.source,
              created_at: c.solution.created_at.toISOString(),
              file: c.solution.file
                ? {
                    id: c.solution.file.id,
                    filename: c.solution.file.filename,
                    uploaded_at: c.solution.file.uploaded_at.toISOString(),
                  }
                : null,
            }
          : null,
        reviewer: c.reviewer,
        standard_module: c.standard_module ?? null,
        requirement_theme: c.requirement_theme ?? null,
        requirements_breakdown:
          (breakdown?.requirements_breakdown as unknown as import("@/lib/domain/requirementsBreakdown").RequirementsBreakdown | null) ??
          null,
        breakdown_generated_at: breakdown?.breakdown_generated_at?.toISOString() ?? null,
        breakdown_generated_by: breakdown?.breakdown_generated_by ?? null,
        ownerCandidates,
      }}
    />
  );
}
