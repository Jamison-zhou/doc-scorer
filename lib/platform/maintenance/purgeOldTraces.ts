/**
 * lib/platform/maintenance/purgeOldTraces.ts
 *
 * 纯函数：删除 retentionDays 天前的 LLMCallTrace 行。
 *
 * 使用场景：
 *   1. admin 手动触发（app/api/admin/maintenance/route.ts purge_traces action）
 *   2. 生产环境 instrumentation.ts 每 24h 自动调度
 *
 * 预测：12 个月 ~100 GB LLMCallTrace 数据（R2 审查报告）。
 * 90 天 retention 将磁盘占用控制在 ~25 GB。
 */

import { db } from "@/lib/platform/db";

/**
 * 删除 retentionDays 天前的 LLMCallTrace。
 * @returns 实际删除行数
 */
export async function purgeOldTraces(retentionDays = 90): Promise<number> {
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
  const result = await db.lLMCallTrace.deleteMany({
    where: { called_at: { lt: cutoff } },
  });
  return result.count;
}
