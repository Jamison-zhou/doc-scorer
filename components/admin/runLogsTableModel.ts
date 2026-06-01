export interface RunLogsProviderUsage {
  name: string;
  tIn: number;
  tOut: number;
}

export interface RunLogsStats {
  total: number;
  p50: number;
  p95: number;
  p99: number;
  failRate: number;
  providers: RunLogsProviderUsage[];
}

export interface RunLogsQueryState {
  statusFilter: string;
  userFilter: string;
  qDebounced: string;
  page: number;
  pageSize?: number;
}

export interface RunLogsStatusCounts {
  all: number;
  completed: number;
  running: number;
  queued: number;
  failed: number;
}

export interface RunLogsStatusChip {
  key: string;
  label: string;
  count: number;
}

export interface RunLogsPaginationInput {
  page: number;
  total: number;
  pageSize: number;
}

export interface RunLogsLatencyRow {
  label: string;
  value: string;
  hint: string;
}

const STATUS_LABELS: Record<string, string> = {
  completed: "完成",
  running: "进行中",
  queued: "排队",
  failed: "失败",
};

export function formatRunLogTime(iso: string | null, now = new Date()): string {
  if (!iso) return "—";

  const date = new Date(iso);
  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date(now.getTime() - 86_400_000);
  const isYesterday = date.toDateString() === yesterday.toDateString();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");

  if (isToday) return `${hh}:${mm}:${ss}`;
  if (isYesterday) return `昨天 ${hh}:${mm}`;
  return `${date.getMonth() + 1}/${date.getDate()} ${hh}:${mm}`;
}

export function formatRunLogDuration(start: string | null, end: string | null): string {
  if (!start || !end) return "—";

  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatRunLogTokenK(value: number | null): string {
  if (value == null) return "0";
  if (value < 1000) return String(value);
  return `${(value / 1000).toFixed(1)}k`;
}

export function buildRunLogsQueryString({
  statusFilter,
  userFilter,
  qDebounced,
  page,
  pageSize = 20,
}: RunLogsQueryState) {
  const qs = new URLSearchParams();
  if (statusFilter !== "all") qs.set("status", statusFilter);
  if (userFilter !== "all") qs.set("user", userFilter);
  if (qDebounced) qs.set("q", qDebounced);
  qs.set("pageSize", String(pageSize));
  qs.set("page", String(page));
  return qs.toString();
}

export function buildRunLogsExportHref(queryString: string) {
  return `/api/admin/runlogs/export?${queryString}`;
}

export function isRunLogsInitialRequest({ statusFilter, userFilter, qDebounced, page }: RunLogsQueryState) {
  return statusFilter === "all" && userFilter === "all" && !qDebounced && page === 1;
}

export function buildRunLogsStatusChips(counts: RunLogsStatusCounts): RunLogsStatusChip[] {
  return [
    { key: "all", label: "全部", count: counts.all },
    { key: "completed", label: "完成", count: counts.completed },
    { key: "running", label: "进行中", count: counts.running },
    { key: "queued", label: "排队", count: counts.queued },
    { key: "failed", label: "失败", count: counts.failed },
  ];
}

export function buildRunLogsPagination({ page, total, pageSize }: RunLogsPaginationInput) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    totalPages,
    canPrev: page > 1,
    canNext: page < totalPages,
    prevPage: Math.max(1, page - 1),
    nextPage: Math.min(totalPages, page + 1),
  };
}

export function buildRunLogsStatsSummary(stats: RunLogsStats | null | undefined) {
  if (!stats) return "加载中…";
  return `${stats.total.toLocaleString()} 次检测 · P95 ${(stats.p95 / 1000).toFixed(1)}s · 失败率 ${stats.failRate.toFixed(1)}%`;
}

export function buildRunLogsLatencyRows(stats: RunLogsStats | null | undefined): RunLogsLatencyRow[] {
  return [
    { label: "一半在此内", value: stats ? (stats.p50 / 1000).toFixed(1) : "—", hint: "中位数" },
    { label: "95% 在此内", value: stats ? (stats.p95 / 1000).toFixed(1) : "—", hint: "多数情况" },
    { label: "最长", value: stats ? (stats.p99 / 1000).toFixed(1) : "—", hint: "长文档" },
  ];
}

function formatRunLogsLargeToken(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
}

export function buildRunLogsTokenUsage(providers: RunLogsProviderUsage[]) {
  const inputTotal = providers.reduce((sum, provider) => sum + provider.tIn, 0);
  const outputTotal = providers.reduce((sum, provider) => sum + provider.tOut, 0);
  const total = inputTotal + outputTotal;
  const inputPercent = total > 0 ? (inputTotal / total) * 100 : 0;

  return {
    inputTotal,
    outputTotal,
    total,
    inputPercent,
    outputPercent: 100 - inputPercent,
    totalLabel: formatRunLogsLargeToken(total),
    inputLabel: formatRunLogsLargeToken(inputTotal),
    outputLabel: formatRunLogsLargeToken(outputTotal),
  };
}

export function buildRunLogsTokenCardState(stats: RunLogsStats | null | undefined):
  | { state: "loading" }
  | { state: "empty" }
  | { state: "ready"; usage: ReturnType<typeof buildRunLogsTokenUsage> } {
  if (!stats) return { state: "loading" };
  if (stats.providers.length === 0) return { state: "empty" };
  return { state: "ready", usage: buildRunLogsTokenUsage(stats.providers) };
}

export function buildRunLogStatusBadgeMeta(status: string) {
  return {
    className: status === "completed" ? "ok" : status === "running" ? "run" : status === "queued" ? "queue" : "fail",
    tagClassName: status === "completed" ? "at-tag-ok" : status === "failed" ? "at-tag-fail" : "at-tag-q",
    label: STATUS_LABELS[status] ?? status,
  };
}

export function buildRunLogGradeTagClass(grade: string) {
  if (grade === "A") return "at-tag-ok";
  if (grade === "B") return "at-tag-accent";
  if (grade === "C") return "at-tag-mid";
  return "at-tag-fail";
}
