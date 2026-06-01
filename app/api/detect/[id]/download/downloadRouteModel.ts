export type DownloadErrorCode = "UNAUTHORIZED" | "NOT_FOUND" | "FORBIDDEN" | "REPORT_NOT_READY";

export interface DownloadErrorBody {
  error: DownloadErrorCode;
  message: string;
  status?: string;
}

export interface DownloadBlocker {
  status: 401 | 403 | 404 | 409;
  body: DownloadErrorBody;
  headers: Record<string, string>;
}

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const DEFAULT_ERROR_STATUS: Record<Exclude<DownloadErrorCode, "REPORT_NOT_READY">, DownloadBlocker["status"]> = {
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  FORBIDDEN: 403,
};

export function buildDownloadError(
  error: Exclude<DownloadErrorCode, "REPORT_NOT_READY">,
  message: string,
  status = DEFAULT_ERROR_STATUS[error],
): DownloadBlocker {
  return {
    status,
    body: { error, message },
    headers: NO_STORE_HEADERS,
  };
}

export function canDownloadRun(
  sessionUser: { userId: string; role?: string | null },
  run: { userId: string },
): boolean {
  return run.userId === sessionUser.userId || sessionUser.role === "admin";
}

export function getDownloadStatusBlocker(status: string): DownloadBlocker | null {
  if (status === "completed") return null;

  return {
    status: 409,
    body: {
      error: "REPORT_NOT_READY",
      message: "报告尚未生成完成",
      status,
    },
    headers: NO_STORE_HEADERS,
  };
}

export function buildPrettyReportBody(report: unknown): string {
  return JSON.stringify(report ?? {}, null, 2);
}

export function formatDownloadDate(date: Date | null | undefined): string {
  const d = date ?? new Date();
  return d.toISOString().slice(0, 10);
}

export function buildDownloadFilename(runId: string, completedAt: Date | null | undefined): string {
  return `report-${runId}-${formatDownloadDate(completedAt)}.json`;
}

export function buildDownloadAttachmentHeaders(filename: string): Record<string, string> {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  };
}
