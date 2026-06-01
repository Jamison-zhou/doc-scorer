/**
 * 报告页 /detect/[id] —— 业务端 (P4 Phase 4 重写, server shell)
 *
 * 职责:
 *  1. session 校验 (middleware 已守卫)
 *  2. 拉 DetectionRun (含 file)
 *  3. 权限:owner 或 admin → 否则 404
 *  4. status 分发:
 *     - completed → ReportView
 *     - queued/running → ProgressView (轮询)
 *     - failed → FailedView
 *  5. 顶部统一渲染 TopNav
 *
 * 视觉:design.css 统一风格。
 */

import { notFound } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { TopNav } from "@/components/business/TopNav";
import { ReportView } from "./ReportView";
import { VerificationReportView } from "./VerificationReportView";
import { ProgressView } from "./ProgressView";
import { CompareShell } from "./CompareShell";
import { SolutionAttachSection } from "@/components/business/SolutionAttachSection";
import type { DetectionReport } from "@/lib/domain/types";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";
import type { ScoreBreakdown } from "@/lib/domain/scoring";
import type { VerificationReport } from "@/lib/domain/verificationTypes";
import { FailedView } from "./ReportPageParts";
import {
  buildReportCompletedIso,
  buildSolutionAttachInitialCase,
  canUseCompareRun,
  getReportPageMode,
  isReportProgressStatus,
  normalizeCompareWithParam,
  selectEffectiveCompareId,
} from "./reportPageModel";

export const metadata = {
  title: "检测报告 · doc-scorer",
};

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ReportPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const sp = await searchParams;
  const compareWithId = normalizeCompareWithParam(sp.compareWith, id);
  const session = await auth();
  if (!session?.user?.id) notFound();

  const profile = await db.user.findUnique({
    where: { id: session.user.id },
    select: { avatar_url: true },
  });

  const run = await db.detectionRun.findUnique({
    where: { id },
    select: {
      id: true,
      user_id: true,
      status: true,
      stage: true,
      detection_report: true,
      verification_report: true,
      extracted_text: true,
      holistic_report: true,
      error_message: true,
      completed_at: true,
      high_count: true,
      adoption_rate: true,
      prev_run_id: true,
      version_number: true,
      score: true,
      grade: true,
      score_breakdown: true,
      file: { select: { filename: true, uploaded_at: true } },
      cases: {
        take: 1,
        orderBy: { requirement_seq: "asc" as const },
        select: {
          id: true,
          outcome: true,
          solution: { select: { id: true, title: true, source: true, file: { select: { filename: true } } } },
        },
      },
    },
  });
  if (!run) notFound();

  const isOwner = run.user_id === session.user.id;
  const isAdmin = session.user.role === "admin";
  const canViewAdminCase = hasPermission(session, "module:cases");
  if (!isOwner && !isAdmin) notFound();

  // 对比模式: URL ?compareWith= 优先; 否则若本 run 已关联 prev_run_id(提交新版本 / 同文件名兜底),
  // 自动拉上一版并排对比 —— 避免仅依赖客户端跳转带参导致对比区丢失。
  const effectiveCompareId = selectEffectiveCompareId({
    explicitCompareId: compareWithId,
    prevRunId: run.prev_run_id ?? null,
    currentRunId: id,
  });

  let compareRun: {
    id: string;
    detection_report: unknown;
    holistic_report: unknown;
    completed_at: Date | null;
    file: { filename: string; uploaded_at: Date };
  } | null = null;

  if (effectiveCompareId) {
    const cr = await db.detectionRun.findUnique({
      where: { id: effectiveCompareId },
      select: {
        id: true,
        user_id: true,
        status: true,
        detection_report: true,
        holistic_report: true,
        completed_at: true,
        file: { select: { filename: true, uploaded_at: true } },
      },
    });
    // 权限: 只允许看自己的 run 或 admin 看任意
    if (canUseCompareRun(cr, { viewerUserId: session.user.id, isAdmin })) {
      compareRun = cr;
    }
  }

  const report = run.detection_report as unknown as DetectionReport | null;
  const verificationReport = run.verification_report as unknown as VerificationReport | null;

  // #C 采纳率:如果有 prev_run_id 就拉上一版的 total_issues 供展示用
  let prevTotalIssues: number | null = null;
  if (run.prev_run_id) {
    const prevRun = await db.detectionRun.findUnique({
      where: { id: run.prev_run_id },
      select: { total_issues: true },
    });
    prevTotalIssues = prevRun?.total_issues ?? null;
  }

  // 修订链版本号:worker 落库时算好,这里直接读单字段(替代之前 N 次串行查询)
  const runVersion = run.version_number;
  const pageMode = getReportPageMode({
    status: run.status,
    hasVerificationReport: Boolean(verificationReport),
    hasDetectionReport: Boolean(report),
  });

  return (
    <>
      <TopNav
        userName={session.user.name ?? "presales"}
        userEmail={session.user.email ?? ""}
        userRole={session.user.role ?? "presales"}
        userAvatarUrl={profile?.avatar_url}
      />
      {(() => {
        if (pageMode === "progress" && isReportProgressStatus(run.status)) {
          return <ProgressView runId={run.id} initialStatus={run.status} initialStage={run.stage} />;
        }
        if (pageMode === "failed") {
          return <FailedView runId={run.id} errorMessage={run.error_message ?? "未知错误"} />;
        }

        // 验证模式: verification_report 存在时渲染 VerificationReportView
        if (pageMode === "verification" && verificationReport) {
          return (
            <VerificationReportView
              runId={run.id}
              runVersion={runVersion}
              completedAt={buildReportCompletedIso(run.completed_at, run.file.uploaded_at)}
              filename={run.file.filename}
              verificationReport={verificationReport}
              scoreBreakdown={(run.score_breakdown as unknown as ScoreBreakdown | null) ?? null}
              runScore={run.score ?? null}
              runGrade={run.grade ?? null}
              prevRunId={run.prev_run_id ?? null}
              adoptionRate={run.adoption_rate ?? null}
            />
          );
        }

        if (pageMode === "missing-report" || !report) {
          return <FailedView runId={run.id} errorMessage="报告数据缺失,请联系管理员" />;
        }

        const compareReport = compareRun?.detection_report as DetectionReport | null ?? null;
        const currentHolistic = run.holistic_report as HolisticReviewReport | null;
        const compareHolistic = compareRun?.holistic_report as HolisticReviewReport | null ?? null;

        return (
          <>
            <ReportView
              runId={run.id}
              report={report}
              completedAt={buildReportCompletedIso(run.completed_at, run.file.uploaded_at)}
              filename={run.file.filename}
              extractedText={run.extracted_text}
              holisticReport={currentHolistic}
              adoptionRate={run.adoption_rate ?? null}
              prevTotalIssues={prevTotalIssues}
              runVersion={runVersion}
              runScore={run.score ?? null}
              runGrade={run.grade ?? null}
              runBreakdown={(run.score_breakdown as unknown as ScoreBreakdown | null) ?? null}
            />
            {/* 版本对比: URL compareWith 或 prev_run_id 关联到上一版时显示 (验证模式下已跳出,不执行到此) */}
            {compareReport && compareRun && (
              <CompareShell
                currentRunId={run.id}
                currentFilename={run.file.filename}
                currentCompletedAt={buildReportCompletedIso(run.completed_at, run.file.uploaded_at)}
                currentReport={report}
                currentHolistic={currentHolistic}
                compareRunId={compareRun.id}
                compareFilename={compareRun.file.filename}
                compareCompletedAt={buildReportCompletedIso(compareRun.completed_at, compareRun.file.uploaded_at)}
                compareReport={compareReport}
                compareHolistic={compareHolistic}
              />
            )}
            {isOwner && (
              <SolutionAttachSection
                runId={run.id}
                lintPassed={(run.high_count ?? 0) === 0}
                canViewAdminCase={canViewAdminCase}
                initialCase={buildSolutionAttachInitialCase(run.cases)}
              />
            )}
          </>
        );
      })()}
    </>
  );
}
