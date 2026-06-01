export const RUNLOG_EXPORT_MAX = 5000;
export const statsCacheHeaders = { "Cache-Control": "private, max-age=60" };

export interface RunlogListRow {
  id: string;
  started_at: Date | null;
  completed_at: Date | null;
  status: string;
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  llm_calls: number | null;
  total_tokens_input: number | null;
  total_tokens_output: number | null;
  error_message: string | null;
  version_number: number | null;
  verification_report: unknown;
  score: number | null;
  grade: string | null;
  user: { id: string; name: string; email: string | null } | null;
  file: { filename: string } | null;
}

export interface RunlogExportRow {
  id: string;
  status: string;
  started_at: Date | null;
  completed_at: Date | null;
  total_issues: number | null;
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  llm_calls: number | null;
  total_tokens_input: number | null;
  total_tokens_output: number | null;
  error_message: string | null;
  file: { filename: string; size: number } | null;
  user: { email: string | null; name: string } | null;
}

export interface CompletedRunTiming {
  started_at: Date | null;
  completed_at: Date | null;
}

export interface RunlogsStatsInput {
  total: number;
  failed: number;
  completedRuns: CompletedRunTiming[];
  tokenSums: { tokens_input?: number | null; tokens_output?: number | null };
}

export function serializeRunlogRow(r: RunlogListRow) {
  return {
    id: r.id,
    started_at: r.started_at?.toISOString() ?? null,
    completed_at: r.completed_at?.toISOString() ?? null,
    user_name: r.user?.name ?? "—",
    user_email: r.user?.email ?? "",
    user_id: r.user?.id ?? "",
    filename: r.file?.filename ?? "(已删)",
    status: r.status,
    high_count: r.high_count,
    mid_count: r.mid_count,
    low_count: r.low_count,
    llm_calls: r.llm_calls,
    tokens_input: r.total_tokens_input,
    tokens_output: r.total_tokens_output,
    error_message: r.error_message,
    version_number: r.version_number,
    verification_report: Boolean(r.verification_report),
    score: r.score,
    grade: r.grade,
  };
}

export function csvEscapeRunlogValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function getRunlogElapsedSeconds(startedAt: Date | null, completedAt: Date | null): string {
  return startedAt && completedAt ? ((completedAt.getTime() - startedAt.getTime()) / 1000).toFixed(1) : "";
}

export function formatRunlogExportUser(user: RunlogExportRow["user"]): string {
  return user ? user.name + (user.email ? `<${user.email}>` : "") : "";
}

export function buildRunlogsCsv(items: RunlogExportRow[]): string {
  const headers = [
    "run_id", "status", "started_at", "completed_at", "elapsed_s",
    "filename", "file_kb", "user", "total_issues", "high", "mid", "low",
    "llm_calls", "tokens_in", "tokens_out", "error",
  ];
  const lines = [headers.join(",")];
  for (const r of items) {
    lines.push([
      r.id, r.status,
      r.started_at?.toISOString() ?? "",
      r.completed_at?.toISOString() ?? "",
      getRunlogElapsedSeconds(r.started_at, r.completed_at),
      r.file?.filename ?? "",
      r.file ? Math.round(r.file.size / 1024) : "",
      formatRunlogExportUser(r.user),
      r.total_issues, r.high_count, r.mid_count, r.low_count,
      r.llm_calls, r.total_tokens_input, r.total_tokens_output,
      r.error_message,
    ].map(csvEscapeRunlogValue).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}

export function buildRunlogsExportHeaders(now = new Date()): Record<string, string> {
  return {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="runlogs-${now.toISOString().slice(0, 10)}.csv"`,
  };
}

export function getRunlogsStatsSince(days: number, now = Date.now()): Date {
  return new Date(now - days * 86_400_000);
}

function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  return sortedValues[Math.floor(sortedValues.length * p)] ?? 0;
}

export function buildRunlogsStatsBody(input: RunlogsStatsInput) {
  const elapsed = input.completedRuns
    .filter((r) => r.started_at && r.completed_at)
    .map((r) => r.completed_at!.getTime() - r.started_at!.getTime())
    .sort((a, b) => a - b);
  const tokensInput = input.tokenSums.tokens_input ?? 0;
  const tokensOutput = input.tokenSums.tokens_output ?? 0;

  return {
    total: input.total,
    p50: percentile(elapsed, 0.5),
    p95: percentile(elapsed, 0.95),
    p99: percentile(elapsed, 0.99),
    failRate: input.total > 0 ? (input.failed / input.total) * 100 : 0,
    providers:
      tokensInput + tokensOutput > 0
        ? [{ name: "all", tIn: tokensInput, tOut: tokensOutput }]
        : [],
  };
}
