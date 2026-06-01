import type {
  UsageBuckets,
  UsageDailyTokenPoint,
  UsageDailyTokenRow,
  UsageStageMeta,
  UsageUserRunCount,
} from "./usageTypes";

export const STAGE_META: Record<string, UsageStageMeta> = {
  extract: {
    name: "提取需求点",
    hint: "把文档里的需求条目一条条抠出来",
  },
  d3: {
    name: "承诺闭环检查",
    hint: "检查每条承诺是否有交付时间 / 责任方 / 验收标准",
  },
  d0_holistic: {
    name: "整篇综述打分",
    hint: "给整份文档打总分,写一段综合点评",
  },
  d0_verification: {
    name: "修订版核对",
    hint: "拿上一版的问题清单,逐条核对当前版本是否已修复",
  },
  requirements_breakdown: {
    name: "B 级需求拆分",
    hint: "把需求拆成可交付的研发任务清单",
  },
  rewrite: {
    name: "生成改写示例",
    hint: "针对发现的问题逐条给改写参考",
  },
};

export function formatUsageNumber(n: number | bigint | null | undefined): string {
  if (n === null || n === undefined) return "0";
  return Number(n).toLocaleString();
}

export function getUsageBucketMax(buckets: UsageBuckets): number {
  return Math.max(buckets.bucket0, buckets.bucket1to5, buckets.bucket5plus, 1);
}

export function calculateDailyOutputShare(points: UsageDailyTokenPoint[]): number {
  if (points.length === 0) return 30;

  const totalIn = points.reduce((sum, point) => sum + point.tIn, 0);
  const totalOut = points.reduce((sum, point) => sum + point.tOut, 0);
  const total = totalIn + totalOut;

  return total > 0 ? Math.round((totalOut / total) * 100) : 30;
}

export function buildUsageBuckets(totalUsers: number, userRunCounts: UsageUserRunCount[]): UsageBuckets {
  return {
    bucket0: Math.max(0, totalUsers - userRunCounts.length),
    bucket1to5: userRunCounts.filter((row) => {
      const count = Number(row.cnt);
      return count >= 1 && count <= 5;
    }).length,
    bucket5plus: userRunCounts.filter((row) => Number(row.cnt) > 5).length,
  };
}

export function calculateAverageRuns(activeUsers: number, monthRuns: number): number {
  return activeUsers > 0 ? Math.round(monthRuns / activeUsers) : 0;
}

export function calculateAverageTokens(
  activeUsers: number,
  tokensInput: number | bigint | null | undefined,
  tokensOutput: number | bigint | null | undefined,
): number {
  if (activeUsers === 0) return 0;
  return Math.round((Number(tokensInput ?? 0) + Number(tokensOutput ?? 0)) / activeUsers);
}

export function mapDailyTokenRows(rows: UsageDailyTokenRow[]): UsageDailyTokenPoint[] {
  return rows.map((row) => ({
    day: row.day,
    tIn: Number(row.t_in),
    tOut: Number(row.t_out),
  }));
}

export function getStageMeta(stage: string): UsageStageMeta {
  return STAGE_META[stage] ?? { name: stage, hint: "" };
}
