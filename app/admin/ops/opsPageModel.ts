export type OpsAiStatus = {
  kind: "ok" | "warn" | "bad";
  line: string;
};

type OpsActiveLlm = {
  name: string;
  api_protocol: string;
  model: string;
} | null;

type OpsLastLlmCall = {
  called_at: Date;
  error: string | null;
} | null;

export interface OpsCompletedRunTiming {
  started_at: Date | null;
  completed_at: Date | null;
}

export interface OpsErrorCountRow {
  stage: string;
  cnt: bigint | number;
}

export function getOpsCutoffs(now = Date.now()): { since30: Date; since24h: Date } {
  return {
    since30: new Date(now - 30 * 86_400_000),
    since24h: new Date(now - 24 * 60 * 60 * 1000),
  };
}

function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  return sortedValues[Math.floor(sortedValues.length * p)] ?? 0;
}

export function calculateOpsLatencyPercentiles(completedRuns: OpsCompletedRunTiming[]): {
  p50: number;
  p95: number;
} {
  const elapsed = completedRuns
    .filter((run) => run.started_at && run.completed_at)
    .map((run) => run.completed_at!.getTime() - run.started_at!.getTime())
    .sort((a, b) => a - b);

  return {
    p50: percentile(elapsed, 0.5),
    p95: percentile(elapsed, 0.95),
  };
}

export function calculateOpsFailRate(runs30: number, failedRuns30: number): number {
  return runs30 > 0 ? (failedRuns30 / runs30) * 100 : 0;
}

export function buildOpsAiStatus(
  activeLLM: OpsActiveLlm,
  lastLLMCall: OpsLastLlmCall,
): OpsAiStatus {
  if (!activeLLM) {
    return { kind: "bad", line: "未启用任何配置 — 检测流程无法运行" };
  }

  const protoLabel = activeLLM.api_protocol === "anthropic" ? "Anthropic API" : "OpenAI 兼容";
  const recentFail = lastLLMCall?.error
    ? `· 最近一次调用失败 (${lastLLMCall.called_at.toLocaleString("zh-CN", { hour12: false }).slice(5, 16)})`
    : "";

  return {
    kind: recentFail ? "warn" : "ok",
    line: `${activeLLM.name} · ${protoLabel} · ${activeLLM.model}${recentFail ? " " + recentFail : ""}`,
  };
}

export function sumOpsErrorCounts(rows: OpsErrorCountRow[]): number {
  return rows.reduce((sum, row) => sum + Number(row.cnt), 0);
}

export function formatOpsErrorRatio(count: bigint | number, total: number): string {
  if (total <= 0) return "—";
  return `${Math.round((Number(count) / total) * 100)}%`;
}

export function formatOpsTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}
