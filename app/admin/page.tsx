/**
 * /admin 概览首页 (Server Component) — P4 Task 13
 *
 * 最近 30 天 3 个核心指标:
 *   - DetectionRun 数 (总检测次数)
 *   - 活跃用户数 (User.is_active = true,不限 30 天)
 *   - LLMCallTrace 数 (LLM 调用次数,30 天)
 *
 * 3 个查询并行 (Promise.all),Prisma 走默认 connection pool。
 * 无缓存:admin 首页应实时,30 天窗口下单次查询代价低。
 */

import { db } from "@/lib/platform/db";

const THIRTY_DAYS_MS = 30 * 86_400_000;

export default async function AdminHome() {
  const since = new Date(Date.now() - THIRTY_DAYS_MS);
  const [runs30d, activeUsers, llmCalls30d] = await Promise.all([
    db.detectionRun.count({ where: { started_at: { gte: since } } }),
    db.user.count({ where: { is_active: true } }),
    db.lLMCallTrace.count({ where: { called_at: { gte: since } } }),
  ]);

  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="text-lg font-medium mb-4">管理端概览(最近 30 天)</h1>
      <ul className="space-y-2 text-sm">
        <li>
          检测次数:<b>{runs30d}</b>
        </li>
        <li>
          活跃用户:<b>{activeUsers}</b>
        </li>
        <li>
          LLM 调用:<b>{llmCalls30d}</b>
        </li>
      </ul>
    </div>
  );
}
