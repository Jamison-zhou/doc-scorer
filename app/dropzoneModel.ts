import type { ChangeMagnitude } from "@/lib/domain/changeDetector";

export const MAX_BYTES = 10 * 1024 * 1024;
export const ACCEPT = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const POLL_INTERVAL_MS = 2000;

export interface DropzoneFile {
  name: string;
  size: number;
}

export type DropzonePhase<TFile extends DropzoneFile = File> =
  | { kind: "idle" }
  | { kind: "selected"; file: TFile }
  | { kind: "preflight"; file: TFile }
  | { kind: "large_change"; file: TFile; magnitude: ChangeMagnitude }
  | { kind: "uploading"; file: TFile }
  | { kind: "queued"; runId: string; filename: string }
  | { kind: "running"; runId: string; filename: string }
  | { kind: "failed"; runId: string; filename: string; errorMessage: string };

export interface DropzoneProps {
  prevRunId?: string;
  prevFilename?: string;
}

export const STATUS_TEXT: Record<"queued" | "running", string> = {
  queued: "已排队,等待开始…",
  running: "正在跑 全文复核 + 数值校对,大约 30 秒…",
};

interface ApiErrorPayload {
  error?: string;
  message?: string;
  used?: number;
  limit?: number;
  maxBytes?: number;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function validateDocxFile(file: DropzoneFile): string | null {
  if (!/\.docx$/i.test(file.name)) {
    return "只支持 .docx 文件";
  }
  if (file.size > MAX_BYTES) {
    return `文件超过 ${formatBytes(MAX_BYTES)} 上限(当前 ${formatBytes(file.size)})`;
  }
  return null;
}

export function mapApiError(json: ApiErrorPayload): string {
  switch (json.error) {
    case "QUOTA_EXCEEDED":
      return `今日检测配额已用完(${json.used ?? "?"} / ${json.limit ?? "?"}),次日 0 点重置`;
    case "FILE_TOO_LARGE":
      return `文件超过 ${json.maxBytes ? formatBytes(json.maxBytes) : "上限"}`;
    case "INVALID_FILE_TYPE":
      return "只支持 .docx 文件";
    case "MISSING_FILE":
      return "请先选择文件";
    case "UNAUTHORIZED":
      return "登录已过期,请重新登录";
    default:
      return json.message ?? "上传失败,请重试";
  }
}

export function getActiveFile<TFile extends DropzoneFile>(phase: DropzonePhase<TFile>): TFile | null {
  return phase.kind === "selected" || phase.kind === "uploading" ? phase.file : null;
}

export function isUploadingPhase<TFile extends DropzoneFile>(phase: DropzonePhase<TFile>): boolean {
  return phase.kind === "uploading";
}
