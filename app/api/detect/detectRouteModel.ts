export const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface QuotaExceededState {
  used: number;
  limit: number;
  resetAt: Date;
}

export interface DetectionRunDataOptions {
  userId: string;
  fileId: string;
  explicitPrevRunId: string | null;
  forceFullReview: boolean;
}

export interface DetectionHistoryRun {
  id: string;
  status: string;
  detection_report: unknown;
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  total_issues: number | null;
  file: {
    filename: string;
    uploaded_at: Date;
  };
}

export interface DetectionHistoryItem {
  runId: string;
  projectName: string;
  status: string;
  uploadedAt: string;
  severity?: {
    high: number | null;
    mid: number | null;
    low: number | null;
  };
  totalIssues?: number | null;
}

export function readMaxUploadBytes(raw = process.env.MAX_UPLOAD_BYTES): number {
  if (!raw) return DEFAULT_MAX_UPLOAD_BYTES;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_MAX_UPLOAD_BYTES;
}

export function formatFileId(uuid: string): string {
  return uuid.replace(/-/g, "");
}

export function isSupportedDocxFile(file: Pick<File, "type" | "name">): boolean {
  return file.type === DOCX_MIME || /\.docx$/i.test(file.name);
}

export function readUploadOptions(form: FormData): {
  forceFullReview: boolean;
  requestedPrevRunId: string | null;
} {
  const rawPrevRunId = form.get("prev_run_id");

  return {
    forceFullReview: form.get("force_full_review") === "true",
    requestedPrevRunId:
      typeof rawPrevRunId === "string" && rawPrevRunId.length > 0 ? rawPrevRunId : null,
  };
}

export function buildQuotaExceededBody(quota: QuotaExceededState): {
  error: "QUOTA_EXCEEDED";
  message: string;
  used: number;
  limit: number;
  resetAt: string;
} {
  return {
    error: "QUOTA_EXCEEDED",
    message: "今日检测次数已达上限",
    used: quota.used,
    limit: quota.limit,
    resetAt: quota.resetAt.toISOString(),
  };
}

export function buildDetectionRunData({
  userId,
  fileId,
  explicitPrevRunId,
  forceFullReview,
}: DetectionRunDataOptions): {
  user_id: string;
  file_id: string;
  status: "queued";
  prev_run_id?: string;
  force_full_review?: true;
} {
  return {
    user_id: userId,
    file_id: fileId,
    status: "queued",
    ...(explicitPrevRunId ? { prev_run_id: explicitPrevRunId } : {}),
    ...(forceFullReview ? { force_full_review: true as const } : {}),
  };
}

export function parseDetectHistoryLimit(rawLimit: string | null): number {
  const parsed = Number.parseInt(rawLimit ?? "10", 10);
  return Number.isFinite(parsed) ? Math.max(1, Math.min(50, parsed)) : 10;
}

function getProjectNameFromReport(report: unknown, fallbackFilename: string): string {
  if (report && typeof report === "object" && !Array.isArray(report)) {
    const projectName = (report as Record<string, unknown>).project_name;
    if (typeof projectName === "string") return projectName;
  }

  return fallbackFilename;
}

export function toDetectHistoryItem(run: DetectionHistoryRun): DetectionHistoryItem {
  const item: DetectionHistoryItem = {
    runId: run.id,
    projectName: getProjectNameFromReport(run.detection_report, run.file.filename),
    status: run.status,
    uploadedAt: run.file.uploaded_at.toISOString(),
  };

  if (run.status === "completed") {
    item.severity = {
      high: run.high_count,
      mid: run.mid_count,
      low: run.low_count,
    };
    item.totalIssues = run.total_issues;
  }

  return item;
}
