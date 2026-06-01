export type ReportPageMode = "progress" | "failed" | "verification" | "missing-report" | "report";
export type ReportProgressStatus = "queued" | "running";

export interface CompareRunVisibilityLike {
  user_id: string;
  status: string;
  detection_report: unknown;
}

export interface SolutionAttachCaseLike {
  id: string;
  outcome: string;
  solution: {
    id: string;
    title: string;
    source: string;
    file: { filename: string } | null;
  } | null;
}

export function normalizeCompareWithParam(value: string | string[] | undefined, currentRunId: string): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === currentRunId) return null;
  return trimmed;
}

export function selectEffectiveCompareId({
  explicitCompareId,
  prevRunId,
  currentRunId,
}: {
  explicitCompareId: string | null;
  prevRunId: string | null;
  currentRunId: string;
}): string | null {
  if (explicitCompareId) return explicitCompareId;
  if (prevRunId && prevRunId !== currentRunId) return prevRunId;
  return null;
}

export function canUseCompareRun(
  compareRun: CompareRunVisibilityLike | null,
  viewer: { viewerUserId: string; isAdmin: boolean },
): boolean {
  if (!compareRun) return false;
  return compareRun.status === "completed" &&
    Boolean(compareRun.detection_report) &&
    (compareRun.user_id === viewer.viewerUserId || viewer.isAdmin);
}

export function getReportPageMode({
  status,
  hasVerificationReport,
  hasDetectionReport,
}: {
  status: string;
  hasVerificationReport: boolean;
  hasDetectionReport: boolean;
}): ReportPageMode {
  if (status === "queued" || status === "running") return "progress";
  if (status === "failed") return "failed";
  if (hasVerificationReport) return "verification";
  if (!hasDetectionReport) return "missing-report";
  return "report";
}

export function isReportProgressStatus(status: string): status is ReportProgressStatus {
  return status === "queued" || status === "running";
}

export function buildReportCompletedIso(completedAt: Date | null, uploadedAt: Date): string {
  return (completedAt ?? uploadedAt).toISOString();
}

export function buildSolutionAttachInitialCase(cases: readonly SolutionAttachCaseLike[]) {
  const linkedCase = cases[0] ?? null;
  if (!linkedCase) return null;
  return {
    id: linkedCase.id,
    outcome: linkedCase.outcome,
    solution: linkedCase.solution
      ? {
          id: linkedCase.solution.id,
          title: linkedCase.solution.title,
          source: linkedCase.solution.source,
          filename: linkedCase.solution.file?.filename ?? null,
        }
      : null,
  };
}
