export interface RunDiffCurrentRun {
  id: string;
  user_id: string;
  file_id: string;
  status: string;
  detection_report: unknown;
  completed_at: Date | null;
}

export interface RunDiffUser {
  id: string;
  role?: string | null;
}

export interface RunDiffPreviousRun {
  id: string;
  completed_at: Date | null;
}

export function canAccessRunDiff(run: Pick<RunDiffCurrentRun, "user_id">, user: RunDiffUser) {
  return run.user_id === user.id || user.role === "admin";
}

export function buildRunDiffUnauthorizedBody() {
  return { error: "UNAUTHORIZED" };
}

export function buildRunDiffNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildRunDiffForbiddenBody() {
  return { error: "FORBIDDEN" };
}

export function buildRunDiffCurrentNotCompletedBody() {
  return { error: "CURRENT_NOT_COMPLETED" };
}

export function getRunDiffCurrentBlocker(run: Pick<RunDiffCurrentRun, "status" | "detection_report">) {
  if (run.status !== "completed" || !run.detection_report) {
    return {
      status: 400,
      body: buildRunDiffCurrentNotCompletedBody(),
    };
  }

  return null;
}

export function buildRunDiffPreviousWhere(run: RunDiffCurrentRun) {
  return {
    file_id: run.file_id,
    user_id: run.user_id,
    status: "completed" as const,
    detection_report: { not: undefined },
    completed_at: { lt: run.completed_at ?? undefined, not: null },
    id: { not: run.id },
  };
}

export function buildRunDiffNoPreviousBody() {
  return { has_previous: false };
}

export function buildRunDiffResponseBody(previous: RunDiffPreviousRun, diff: unknown) {
  return {
    has_previous: true,
    previous: {
      id: previous.id,
      completed_at: previous.completed_at?.toISOString() ?? null,
    },
    diff,
  };
}
