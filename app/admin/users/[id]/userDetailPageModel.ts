export interface UserDetailCompletedRunLike {
  started_at: Date | null;
  completed_at: Date | null;
  total_tokens_input: number | null;
  total_tokens_output: number | null;
}

export interface UserDetailKpi {
  k: string;
  v: string;
  unit: string;
  sub: string;
}

export interface UserDetailIssueCountsLike {
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
}

export function buildUserDetailKpis({
  runs30d,
  completedRuns,
}: {
  runs30d: number;
  completedRuns: readonly UserDetailCompletedRunLike[];
}): UserDetailKpi[] {
  const totalTokensIn = completedRuns.reduce((sum, run) => sum + (run.total_tokens_input ?? 0), 0);
  const totalTokensOut = completedRuns.reduce((sum, run) => sum + (run.total_tokens_output ?? 0), 0);
  const elapsedMs = completedRuns
    .filter((run): run is UserDetailCompletedRunLike & { started_at: Date; completed_at: Date } => run.started_at !== null && run.completed_at !== null)
    .map((run) => run.completed_at.getTime() - run.started_at.getTime());
  const avgElapsedMs = elapsedMs.length === 0 ? 0 : elapsedMs.reduce((sum, value) => sum + value, 0) / elapsedMs.length;
  const completedCount = completedRuns.length;
  const completionRate = runs30d > 0 ? (completedCount / runs30d) * 100 : 0;

  return [
    { k: "近 30 天检测", v: String(runs30d), unit: "次", sub: "总检测次数" },
    { k: "完成率", v: completionRate.toFixed(1), unit: "%", sub: `${completedCount} 完成 / ${runs30d - completedCount} 其他` },
    { k: "输入 tokens", v: (totalTokensIn / 1000).toFixed(1), unit: "k", sub: `+ ${(totalTokensOut / 1000).toFixed(1)}k 输出` },
    { k: "平均耗时", v: (avgElapsedMs / 1000).toFixed(1), unit: "s", sub: "仅按完成的检测平均" },
  ];
}

export function buildUserScoreTrend<T>(recentScores: readonly T[]): T[] {
  return recentScores.slice().reverse();
}

export function getRunStatusLabel(status: string): string {
  if (status === "completed") return "已完成";
  if (status === "running") return "进行中";
  if (status === "queued") return "排队中";
  if (status === "failed") return "失败";
  return status;
}

export function getRunStatusBadgeClass(status: string): string {
  if (status === "completed") return "ok";
  if (status === "running") return "run";
  if (status === "queued") return "queue";
  return "fail";
}

export function hasRunIssueCounts(run: UserDetailIssueCountsLike): boolean {
  return run.high_count !== null || run.mid_count !== null || run.low_count !== null;
}

export function formatRunElapsed(startedAt: Date | null, completedAt: Date | null): string {
  if (!startedAt || !completedAt) return "—";
  return `${((completedAt.getTime() - startedAt.getTime()) / 1000).toFixed(1)}s`;
}

export function formatUploadedFileSize(size: number): string {
  return `${(size / 1024).toFixed(1)} KB`;
}

export function formatUserDetailTime(date: Date | null, now = new Date()): string {
  if (!date) return "—";
  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date(now.getTime() - 86_400_000);
  const isYesterday = date.toDateString() === yesterday.toDateString();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  if (isToday) return `今天 ${hours}:${minutes}`;
  if (isYesterday) return `昨天 ${hours}:${minutes}`;
  return `${date.getMonth() + 1}/${date.getDate()} ${hours}:${minutes}`;
}
