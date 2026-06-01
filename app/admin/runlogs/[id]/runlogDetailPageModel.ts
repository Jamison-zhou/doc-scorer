export interface RunlogDetailMetric {
  lbl: string;
  v: string;
  small: string | null;
  sub: string | null;
}

export interface RunlogMetricRunLike {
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
  reportGroupCount: number | null;
}

export interface RunlogTraceLike {
  id: string;
  stage: string;
  seq: number | null;
  tokens_input: number | null;
  tokens_output: number | null;
  elapsed_ms: number | null;
  error: string | null;
  called_at: Date;
  system_prompt: string | null;
  user_prompt: string | null;
  response: string | null;
}

export function formatRunlogTokensK(tokens: number | null): string {
  if (!tokens) return "0";
  if (tokens < 1000) return String(tokens);
  return `${(tokens / 1000).toFixed(1)}k`;
}

export function formatRunlogSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function formatRunlogFullTime(date: Date | null): string {
  if (!date) return "—";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function getRunlogStatusLabel(status: string): string {
  if (status === "completed") return "已完成";
  if (status === "running") return "进行中";
  if (status === "queued") return "排队中";
  if (status === "failed") return "失败";
  return status;
}

export function getRunlogStatusBadgeMeta(status: string): { badgeClass: string; tagClass: string } {
  const badgeClass = status === "completed" ? "ok" : status === "running" ? "run" : status === "queued" ? "queue" : "fail";
  const tagClass = status === "completed" ? "at-tag-ok" : status === "failed" ? "at-tag-fail" : "at-tag-q";
  return { badgeClass, tagClass };
}

export function buildRunlogDetailMetrics(run: RunlogMetricRunLike): RunlogDetailMetric[] {
  const elapsedMs = run.completed_at && run.started_at
    ? run.completed_at.getTime() - run.started_at.getTime()
    : null;

  return [
    {
      lbl: "总耗时",
      v: elapsedMs == null ? "—" : (elapsedMs / 1000).toFixed(1),
      small: elapsedMs == null ? null : "s",
      sub: run.status === "running" ? "进行中" : run.status === "queued" ? "排队中" : null,
    },
    {
      lbl: "检出问题",
      v: String(run.total_issues ?? 0),
      small: null,
      sub: run.reportGroupCount == null ? null : `${run.reportGroupCount} 个章节组`,
    },
    { lbl: "高", v: String(run.high_count ?? 0), small: null, sub: "需重点复核" },
    { lbl: "中", v: String(run.mid_count ?? 0), small: null, sub: "建议修改" },
    { lbl: "低", v: String(run.low_count ?? 0), small: null, sub: "可忽略" },
    {
      lbl: "AI 调用",
      v: String(run.llm_calls ?? 0),
      small: null,
      sub: `${formatRunlogTokensK(run.total_tokens_input)} 输入 / ${formatRunlogTokensK(run.total_tokens_output)} 输出`,
    },
  ];
}

export function getRunlogThemeCount(report: unknown): number {
  if (!report || typeof report !== "object") return 0;
  const themes = (report as { themes?: unknown }).themes;
  return Array.isArray(themes) ? themes.length : 0;
}

export function serializeRunlogTrace(trace: RunlogTraceLike) {
  return {
    id: trace.id,
    stage: trace.stage,
    seq: trace.seq,
    tokens_input: trace.tokens_input ?? 0,
    tokens_output: trace.tokens_output ?? 0,
    elapsed_ms: trace.elapsed_ms ?? 0,
    error: trace.error,
    called_at: trace.called_at.toISOString(),
    system_prompt: trace.system_prompt ?? "",
    user_prompt: trace.user_prompt ?? "",
    response: trace.response ?? "",
  };
}
