export type TimeRange = "week" | "month" | "quarter";

export interface DailyPoint {
  date: string;
  passRate: number;
  avgIssues: number;
  total: number;
}

export interface TopUser {
  name: string;
  email: string;
  count: number;
  avgAdoptionRate: number | null;
}

export interface IssueTheme {
  title: string;
  count: number;
}

export interface OverviewStats {
  passRate: number | null;
  avgSubmissionsPerUser: number | null;
  recheckRate: number | null;
  currentPeriodRuns: number;
  prevPeriodRuns: number;
  dailyTrend: DailyPoint[];
  totalHigh: number;
  totalMid: number;
  totalLow: number;
  topUsers: TopUser[];
  topThemes: IssueTheme[];
}

export type OverviewSeverityRow = {
  total_runs: bigint | number;
  passed_runs: bigint | number;
  sum_high: bigint | number;
  sum_mid: bigint | number;
  sum_low: bigint | number;
};

export type OverviewDailyRow = {
  day: Date;
  total_runs: bigint | number;
  passed_runs: bigint | number;
  sum_issues: bigint | number;
};

export type OverviewTopUserRow = {
  name: string | null;
  email: string | null;
  cnt: bigint | number;
  avg_adoption: number | string | null;
};

export function parseOverviewTimeRange(range: string | undefined): TimeRange {
  return range === "week" || range === "quarter" ? range : "month";
}

export function getOverviewDateRange(range: TimeRange, now = new Date()) {
  let from: Date;
  let prevFrom: Date;

  if (range === "week") {
    const day = now.getDay() === 0 ? 6 : now.getDay() - 1;
    from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day);
    prevFrom = new Date(from.getTime() - 7 * 86_400_000);
  } else if (range === "quarter") {
    const quarter = Math.floor(now.getMonth() / 3);
    from = new Date(now.getFullYear(), quarter * 3, 1);
    prevFrom = new Date(now.getFullYear(), quarter * 3 - 3, 1);
  } else {
    from = new Date(now.getFullYear(), now.getMonth(), 1);
    prevFrom = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  }

  return { from, prevFrom, now };
}

export function mapOverviewSeverityStats(row: OverviewSeverityRow | undefined) {
  const totalRuns = Number(row?.total_runs ?? 0);
  const passedRuns = Number(row?.passed_runs ?? 0);

  return {
    passRate: totalRuns > 0 ? passedRuns / totalRuns : null,
    totalHigh: Number(row?.sum_high ?? 0),
    totalMid: Number(row?.sum_mid ?? 0),
    totalLow: Number(row?.sum_low ?? 0),
  };
}

export function calculateOverviewAverageSubmissionsPerUser(currentPeriodRuns: number, activeUsers: number) {
  return activeUsers > 0 ? currentPeriodRuns / activeUsers : null;
}

export function calculateOverviewRecheckRate(recheckPairs: number, totalPairs: number) {
  return totalPairs > 0 ? recheckPairs / totalPairs : null;
}

export function mapOverviewDailyTrend(rows: OverviewDailyRow[]): DailyPoint[] {
  return rows.map((row) => {
    const total = Number(row.total_runs);
    const passed = Number(row.passed_runs);
    const issues = Number(row.sum_issues);
    const date = new Date(row.day);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return {
      date: `${month}-${day}`,
      passRate: total > 0 ? passed / total : 0,
      avgIssues: total > 0 ? issues / total : 0,
      total: passed,
    };
  });
}

export function mapOverviewTopUsers(rows: OverviewTopUserRow[]): TopUser[] {
  return rows.map((row) => ({
    name: row.name ?? row.email ?? "—",
    email: row.email ?? "",
    count: Number(row.cnt),
    avgAdoptionRate: row.avg_adoption != null ? Number(row.avg_adoption) : null,
  }));
}

export function extractOverviewTopThemes(
  runs: Array<{ holistic_report: unknown }>,
  limit = 10,
): IssueTheme[] {
  const themeCount = new Map<string, number>();

  for (const run of runs) {
    const report = run.holistic_report as {
      themes?: Array<{ title?: string; items?: unknown[] }>;
    } | null;

    for (const theme of report?.themes ?? []) {
      const title = theme.title?.trim();
      if (!title || (theme.items?.length ?? 0) === 0) continue;
      themeCount.set(title, (themeCount.get(title) ?? 0) + 1);
    }
  }

  return Array.from(themeCount.entries())
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function formatOverviewPercent(value: number | null, digits = 1) {
  return value !== null ? `${(value * 100).toFixed(digits)}%` : "—";
}

export function formatOverviewNumber(value: number) {
  return value.toLocaleString("zh-CN");
}

export function getOverviewAdoptionColor(rate: number | null): string {
  if (rate === null) return "var(--ink-4)";
  if (rate >= 0.8) return "var(--ok)";
  if (rate >= 0.6) return "var(--ink-2)";
  return "var(--high)";
}

export function calculateOverviewPeriodDelta(currentPeriodRuns: number, prevPeriodRuns: number) {
  return prevPeriodRuns > 0
    ? ((currentPeriodRuns - prevPeriodRuns) / prevPeriodRuns) * 100
    : null;
}

export function getOverviewSeverityTotal(stats: Pick<OverviewStats, "totalHigh" | "totalMid" | "totalLow">) {
  return stats.totalHigh + stats.totalMid + stats.totalLow;
}

export function getOverviewMaxCount(rows: Array<{ count: number }>) {
  return rows[0]?.count ?? 1;
}
