import { db } from "@/lib/platform/db";
import {
  buildUsageBuckets,
  calculateAverageRuns,
  calculateAverageTokens,
  mapDailyTokenRows,
} from "./usageModel";
import type { UsageDailyTokenRow, UsageStats, UsageUserRunCount } from "./usageTypes";

export async function loadUsageStats(now = new Date()): Promise<UsageStats> {
  const since30 = new Date(now.getTime() - 30 * 86_400_000);
  const sinceMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [total30, byStage, totalUsers, activeUsersRaw, monthTrace, monthRuns, userRunCounts, dailyTokenRows] =
    await Promise.all([
      db.lLMCallTrace.aggregate({
        where: { called_at: { gte: since30 } },
        _sum: { tokens_input: true, tokens_output: true },
        _count: { _all: true },
      }),
      db.lLMCallTrace.groupBy({
        by: ["stage"],
        where: { called_at: { gte: since30 } },
        _sum: { tokens_input: true, tokens_output: true },
        _count: { _all: true },
      }),
      db.user.count(),
      db.$queryRaw<Array<{ cnt: bigint }>>`
        SELECT COUNT(DISTINCT user_id)::bigint AS cnt
          FROM "DetectionRun"
         WHERE started_at >= ${sinceMonth}
      `,
      db.lLMCallTrace.aggregate({
        where: { called_at: { gte: sinceMonth } },
        _sum: { tokens_input: true, tokens_output: true },
        _count: { _all: true },
      }),
      db.detectionRun.count({
        where: { started_at: { gte: sinceMonth } },
      }),
      db.$queryRaw<UsageUserRunCount[]>`
        SELECT user_id, COUNT(*)::bigint AS cnt
          FROM "DetectionRun"
         WHERE started_at >= ${sinceMonth}
         GROUP BY user_id
      `,
      db.$queryRaw<UsageDailyTokenRow[]>`
        SELECT
          to_char(called_at AT TIME ZONE 'Asia/Shanghai', 'MM-DD') AS day,
          COALESCE(SUM(tokens_input), 0)::bigint AS t_in,
          COALESCE(SUM(tokens_output), 0)::bigint AS t_out
        FROM "LLMCallTrace"
        WHERE called_at >= ${since30}
        GROUP BY to_char(called_at AT TIME ZONE 'Asia/Shanghai', 'MM-DD'),
                 date_trunc('day', called_at AT TIME ZONE 'Asia/Shanghai')
        ORDER BY date_trunc('day', called_at AT TIME ZONE 'Asia/Shanghai') ASC
      `,
    ]);

  const activeUsers = Number(activeUsersRaw[0]?.cnt ?? 0);
  const buckets = buildUsageBuckets(totalUsers, userRunCounts);

  return {
    total30,
    byStage,
    totalUsers,
    activeUsers,
    avgRuns: calculateAverageRuns(activeUsers, monthRuns),
    avgTokens: calculateAverageTokens(
      activeUsers,
      monthTrace._sum.tokens_input,
      monthTrace._sum.tokens_output,
    ),
    ...buckets,
    dailyTokens: mapDailyTokenRows(dailyTokenRows),
  };
}
