export type HistoryStatus = "queued" | "running" | "completed" | "failed";

export interface HistoryRun {
  runId: string;
  projectName: string;
  status: HistoryStatus;
  uploadedAt: string;
  severity?: { high: number; mid: number; low: number };
  totalIssues?: number;
  versionNumber?: number;
  mode?: "baseline" | "verification";
  adoptionRate?: number | null;
  prevRunId?: string | null;
  forceFullReview?: boolean;
  verifyStats?: { resolved: number; total: number } | null;
  score?: number | null;
  grade?: "A" | "B" | "C" | "D" | string | null;
}

export interface HistoryListProps {
  runs: HistoryRun[];
  limit?: number;
  statusFilter?: HistoryStatus;
  emptyFilterLabel?: string;
}

export interface MyCasesItem {
  caseId: string;
  runId: string | null;
  title: string;
  outcome: "draft" | "standard" | "custom" | "failed";
  hasSolution: boolean;
  createdAt: string;
}

export interface MyCasesResp {
  items: MyCasesItem[];
  hasMore: boolean;
  nextCursor?: string;
}

export const CASES_LIMIT = 20;

export const STATUS_LBL: Record<HistoryStatus, string> = {
  completed: "已完成",
  running: "进行中",
  queued: "排队中",
  failed: "失败",
};

export const CASE_OUTCOME_LBL: Record<MyCasesItem["outcome"], string> = {
  draft: "待复盘",
  standard: "已用标准模块",
  custom: "大量定制",
  failed: "失败 / 被否",
};

export const CASE_OUTCOME_COLOR: Record<MyCasesItem["outcome"], string> = {
  draft: "var(--ink-3)",
  standard: "var(--ok)",
  custom: "var(--warn)",
  failed: "var(--high)",
};

export function historyBadgeClass(status: HistoryStatus): string {
  return status === "completed" ? "ok" : status === "running" ? "run" : status === "queued" ? "queue" : "fail";
}

export function historyAtTagClass(status: HistoryStatus): string {
  return status === "completed"
    ? "at-tag at-tag-ok"
    : status === "running"
      ? "at-tag at-tag-q"
      : status === "queued"
        ? "at-tag at-tag-q"
        : "at-tag at-tag-fail";
}

export function filterHistoryRunsByStatus(runs: HistoryRun[], statusFilter: HistoryStatus | undefined): HistoryRun[] {
  return statusFilter ? runs.filter((run) => run.status === statusFilter) : runs;
}

export function buildCaseByRunId(caseItems: MyCasesItem[]): Map<string, MyCasesItem> {
  const byRunId = new Map<string, MyCasesItem>();
  caseItems.forEach((caseItem) => {
    if (caseItem.runId) byRunId.set(caseItem.runId, caseItem);
  });
  return byRunId;
}

export function formatHistoryRelativeTime(iso: string, nowMs = Date.now()): string {
  const ms = nowMs - new Date(iso).getTime();
  if (ms < 60_000) return "刚刚";
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)} 分钟前`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)} 小时前`;
  if (ms < 30 * 86_400_000) return `${Math.floor(ms / 86_400_000)} 天前`;
  const uploadedAt = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${uploadedAt.getFullYear()}-${pad(uploadedAt.getMonth() + 1)}-${pad(uploadedAt.getDate())}`;
}
