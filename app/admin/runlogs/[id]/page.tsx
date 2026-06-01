/**
 * /admin/runlogs/[id] —— P-4 单次检测详情 (Server Component, P4 Phase 2)
 *
 * 设计基线:Claude design handoff 的 P-4。
 * 顶部面包屑 + run-meta(file/user/size)+ 6-metric row(总耗时/issues/H/M/L/LLM)
 * 双栏:左 = global_warnings + requirement_groups + issue cards;右 = LLM trace 列表。
 *
 * 数据来源:
 *   - DetectionRun + 关联 user / file
 *   - DetectionReport JSON(detection_report 字段)
 *   - LLMCallTrace 列表(按 called_at asc)
 */

import { notFound } from "next/navigation";
import { db } from "@/lib/platform/db";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import type { Session } from "next-auth";
import type { DetectionReport, Issue } from "@/lib/domain/types";
import { RunDetailGroups } from "@/components/admin/RunDetailGroups";
import { RunDetailTraces } from "@/components/admin/RunDetailTraces";
import {
  RunlogBreadcrumb,
  RunlogDetailHeader,
  RunlogErrorBanner,
  RunlogHolisticSection,
  RunlogMetricsRow,
} from "./RunlogDetailPageParts";
import {
  buildRunlogDetailMetrics,
  serializeRunlogTrace,
} from "./runlogDetailPageModel";

// 单 run 数据基本不变 (除非 status=running),60s cache
export const revalidate = 60;

interface PageProps { params: Promise<{ id: string }> }

export default async function RunDetailPage({ params }: PageProps) {
  const { id } = await params;

  // 双重权限校验(layout/middleware 已守,这里防御)
  const session = (await auth()) as Session | null;
  if (!hasPermission(session, "module:runlogs")) notFound();

  const run = await db.detectionRun.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      file: { select: { id: true, filename: true, size: true } },
    },
  });
  if (!run) notFound();

  // trace 列表 take=200。RunDetailTraces 直接渲染 user_prompt/response,需拉 body 字段。
  const TRACE_TAKE = 200;
  const [traces, traceTotal] = await Promise.all([
    db.lLMCallTrace.findMany({
      where: { run_id: id },
      orderBy: { called_at: "asc" },
      take: TRACE_TAKE,
    }),
    db.lLMCallTrace.count({ where: { run_id: id } }),
  ]);

  const report = (run.detection_report as DetectionReport | null) ?? null;
  const metrics = buildRunlogDetailMetrics({
    status: run.status,
    started_at: run.started_at,
    completed_at: run.completed_at,
    total_issues: run.total_issues,
    high_count: run.high_count,
    mid_count: run.mid_count,
    low_count: run.low_count,
    llm_calls: run.llm_calls,
    total_tokens_input: run.total_tokens_input,
    total_tokens_output: run.total_tokens_output,
    reportGroupCount: report?.requirement_groups.length ?? null,
  });

  return (
    <div className="page">
      <RunlogBreadcrumb runId={run.id} />
      <RunlogDetailHeader run={run} canConvert={hasPermission(session, "module:conversions")} />
      <RunlogMetricsRow metrics={metrics} />
      <RunlogErrorBanner message={run.error_message} />
      <RunlogHolisticSection report={run.holistic_report} />

      {/* 2-col body */}
      <div className="detail-grid">
        <div>
          <RunDetailGroups
            warnings={(report?.global_warnings ?? []) as Issue[]}
            groups={report?.requirement_groups ?? []}
          />
        </div>
        <div>
          <RunDetailTraces
            traces={traces.map(serializeRunlogTrace)}
            totalTraces={traceTotal}
          />
        </div>
      </div>
    </div>
  );
}
