/**
 * /admin/usage — 用量统计 (P5)
 * 聚合 LLMCallTrace 按阶段统计 token 消耗 + 团队匿名聚合。
 * 不展示任何具体用户名或排名。
 */

import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import { UsageKpiStrip } from "./UsageKpiStrip";
import { UsageStageTable } from "./UsageStageTable";
import { UsageTeamCards } from "./UsageTeamCards";
import { UsageTokenTrendCard } from "./UsageTokenTrendCard";
import { loadUsageStats } from "./usageData";

export const dynamic = "force-dynamic";
export const revalidate = 60;

export default async function AdminUsagePage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:usage")) redirect("/");

  const stats = await loadUsageStats();

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 用量统计</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>
            用量统计
          </h1>
          <p
            className="page-sub"
            style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}
          >
            团队聚合用量 · 个人维度数据私有不公开
          </p>
        </div>
      </div>

      <UsageKpiStrip stats={stats} />
      <UsageTokenTrendCard points={stats.dailyTokens} />
      <UsageStageTable stages={stats.byStage} />
      <UsageTeamCards stats={stats} />
    </div>
  );
}
