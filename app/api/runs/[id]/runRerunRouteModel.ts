export type RunRerunMode = "rerun" | "baseline";

export interface RunRerunSource {
  id: string;
  user_id: string;
  file_id: string;
}

export interface RunRerunUser {
  id: string;
  role?: string | null;
}

export interface RunRerunQuota {
  used: number;
  limit: number;
  resetAt: Date;
}

export function canAccessRunRerun(source: RunRerunSource, user: RunRerunUser) {
  return source.user_id === user.id || user.role === "admin";
}

export function buildRerunUnauthorizedBody() {
  return { error: "UNAUTHORIZED" };
}

export function buildRerunNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildRerunForbiddenBody() {
  return { error: "FORBIDDEN" };
}

export function buildRerunFileGoneBody(mode: RunRerunMode) {
  return {
    error: "FILE_GONE",
    message: mode === "baseline" ? "原文件已不存在，无法重新评审" : "原文件已不存在,无法 rerun",
  };
}

export function buildRerunQuotaExceededBody(quota: RunRerunQuota) {
  return {
    error: "QUOTA_EXCEEDED",
    message: "今日检测配额已用完",
    used: quota.used,
    limit: quota.limit,
    resetAt: quota.resetAt.toISOString(),
  };
}

export function buildRerunCreateData(source: RunRerunSource, mode: RunRerunMode) {
  const base = {
    user_id: source.user_id,
    file_id: source.file_id,
    status: "queued" as const,
  };

  if (mode === "baseline") {
    return {
      ...base,
      prev_run_id: source.id,
      force_full_review: true,
    };
  }

  return base;
}

export function buildRerunQueuePayload(runId: string, source: RunRerunSource) {
  return {
    runId,
    userId: source.user_id,
    fileId: source.file_id,
  };
}

export function buildRerunEnqueueErrorBody(mode: RunRerunMode, runId: string) {
  if (mode === "baseline") {
    return {
      error: "INTERNAL_ERROR",
      message: "服务异常，请稍后重试",
      runId,
    };
  }

  return {
    error: "INTERNAL_ERROR",
    message: "服务异常,请稍后重试",
    newRunId: runId,
  };
}

export function buildRerunSuccessBody(mode: RunRerunMode, runId: string) {
  if (mode === "baseline") {
    return { runId };
  }

  return {
    ok: true,
    newRunId: runId,
  };
}
