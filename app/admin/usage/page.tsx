/**
 * /admin/usage — 用量统计 (P5)
 * 聚合 LLMCallTrace 按阶段统计 token 消耗 + 团队匿名聚合。
 * 不展示任何具体用户名或排名。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";

export const dynamic = "force-dynamic";
export const revalidate = 60;

const STAGE_LABEL: Record<string, { name: string; hint: string }> = {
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
  requirements_breakdown: {
    name: "B 级需求拆分",
    hint: "把需求拆成可交付的研发任务清单",
  },
  rewrite: {
    name: "生成改写示例",
    hint: "针对发现的问题逐条给改写参考",
  },
};

async function loadStats() {
  const since30 = new Date(Date.now() - 30 * 86_400_000);

  // 本月起始
  const now = new Date();
  const sinceMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  // 30 天总量
  const total30 = await db.lLMCallTrace.aggregate({
    where: { called_at: { gte: since30 } },
    _sum: { tokens_input: true, tokens_output: true },
    _count: { _all: true },
  });

  // 按 stage 拆 (extract / d3 / d0_holistic / requirements_breakdown / rewrite)
  const byStage = await db.lLMCallTrace.groupBy({
    by: ["stage"],
    where: { called_at: { gte: since30 } },
    _sum: { tokens_input: true, tokens_output: true },
    _count: { _all: true },
  });

  // ── 团队聚合 (匿名) ───────────────────────────────────────────
  // 总用户数
  const totalUsers = await db.user.count();

  // 本月活跃用户 (= 有 DetectionRun 的用户 distinct) — 用 started_at
  const activeUsersRaw = await db.$queryRaw<Array<{ cnt: bigint }>>`
    SELECT COUNT(DISTINCT user_id)::bigint AS cnt
      FROM "DetectionRun"
     WHERE started_at >= ${sinceMonth}
  `;
  const activeUsers = Number(activeUsersRaw[0]?.cnt ?? 0);

  // 本月人均: 本月 LLMCallTrace runs + tokens
  const monthTrace = await db.lLMCallTrace.aggregate({
    where: { called_at: { gte: sinceMonth } },
    _sum: { tokens_input: true, tokens_output: true },
    _count: { _all: true },
  });
  const monthRuns = await db.detectionRun.count({
    where: { started_at: { gte: sinceMonth } },
  });

  const avgRuns = activeUsers > 0 ? Math.round(monthRuns / activeUsers) : 0;
  const avgTokens =
    activeUsers > 0
      ? Math.round(
          (Number(monthTrace._sum.tokens_input ?? 0) +
            Number(monthTrace._sum.tokens_output ?? 0)) /
            activeUsers
        )
      : 0;

  // 本月用量分布分桶 (per user) — raw SQL 避免 groupBy _count 类型问题
  const userRunCounts = await db.$queryRaw<Array<{ user_id: string; cnt: bigint }>>`
    SELECT user_id, COUNT(*)::bigint AS cnt
      FROM "DetectionRun"
     WHERE started_at >= ${sinceMonth}
     GROUP BY user_id
  `;
  const bucket0 = totalUsers - userRunCounts.length; // 0 次
  const bucket1to5 = userRunCounts.filter(
    (r) => Number(r.cnt) >= 1 && Number(r.cnt) <= 5
  ).length;
  const bucket5plus = userRunCounts.filter((r) => Number(r.cnt) > 5).length;

  return {
    total30,
    byStage,
    totalUsers,
    activeUsers,
    avgRuns,
    avgTokens,
    bucket0,
    bucket1to5,
    bucket5plus,
  };
}

function fmtNum(n: number | bigint | null | undefined): string {
  if (n === null || n === undefined) return "0";
  return Number(n).toLocaleString();
}

/** 简单的水平条形图 (纯 CSS, 无外部依赖) */
function HBar({
  label,
  value,
  max,
  color = "var(--accent)",
}: {
  label: string;
  value: number;
  max: number;
  color?: string;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <div style={{ width: 130, fontSize: 13, color: "var(--ink-2)", flexShrink: 0 }}>
        {label}
      </div>
      <div
        style={{
          flex: 1,
          background: "var(--surface-2)",
          borderRadius: 4,
          height: 18,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: color,
            borderRadius: 4,
            transition: "width 0.3s",
          }}
        />
      </div>
      <div
        className="mono tnum"
        style={{ width: 36, textAlign: "right", fontSize: 13, color: "var(--ink)" }}
      >
        {value}
      </div>
    </div>
  );
}

export default async function AdminUsagePage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (session.user.role !== "admin") redirect("/");

  const stats = await loadStats();
  const tIn = Number(stats.total30._sum.tokens_input ?? 0);
  const tOut = Number(stats.total30._sum.tokens_output ?? 0);

  const bucketMax = Math.max(stats.bucket0, stats.bucket1to5, stats.bucket5plus, 1);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">用量统计</h1>
          <p className="page-sub">团队聚合用量 · 个人维度数据私有不公开</p>
        </div>
      </div>

      {/* KPI */}
      <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <Kpi label="近 30 天 AI 调用" num={fmtNum(stats.total30._count._all)} sub="次" />
        <Kpi label="近 30 天输入 tokens" num={fmtNum(tIn)} />
        <Kpi label="近 30 天输出 tokens" num={fmtNum(tOut)} />
      </div>

      {/* 按 stage */}
      <div className="section-title" style={{ marginTop: 24 }}>
        按检测阶段统计(近 30 天)
      </div>
      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>阶段 · 这一步在做什么</th>
              <th style={{ textAlign: "right" }}>调用次数</th>
              <th style={{ textAlign: "right" }}>输入 tokens</th>
              <th style={{ textAlign: "right" }}>输出 tokens</th>
            </tr>
          </thead>
          <tbody>
            {stats.byStage.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  style={{ textAlign: "center", padding: 32, color: "var(--ink-3)" }}
                >
                  近 30 天没有数据
                </td>
              </tr>
            ) : (
              stats.byStage.map((s) => {
                const i = Number(s._sum.tokens_input ?? 0);
                const o = Number(s._sum.tokens_output ?? 0);
                const meta = STAGE_LABEL[s.stage];
                return (
                  <tr key={s.stage}>
                    <td>
                      <div style={{ fontWeight: 500, color: "var(--ink)" }}>
                        {meta?.name ?? s.stage}
                      </div>
                      <div className="muted-2" style={{ fontSize: 11.5, marginTop: 2 }}>
                        {meta?.hint ?? ""}
                      </div>
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right" }}>
                      {fmtNum(s._count._all)}
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right" }}>
                      {fmtNum(i)}
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right" }}>
                      {fmtNum(o)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── 团队聚合卡 ── */}
      <div className="section-title" style={{ marginTop: 32 }}>
        团队聚合(本月 · 匿名)
      </div>
      <div
        className="kpi-grid"
        style={{ gridTemplateColumns: "repeat(3, 1fr)", alignItems: "start" }}
      >
        {/* 卡 1: 规模与活跃 */}
        <div className="panel" style={{ padding: "20px 24px" }}>
          <div className="lbl" style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 12 }}>
            团队规模与活跃
          </div>
          <StatRow label="总注册用户" value={fmtNum(stats.totalUsers)} unit="人" />
          <StatRow label="本月活跃用户" value={fmtNum(stats.activeUsers)} unit="人" />
          <p
            style={{
              fontSize: 11,
              color: "var(--ink-3)",
              marginTop: 12,
              lineHeight: 1.5,
            }}
          >
            活跃 = 本月有至少 1 次检测记录；不显示具体姓名。
          </p>
        </div>

        {/* 卡 2: 人均用量 */}
        <div className="panel" style={{ padding: "20px 24px" }}>
          <div className="lbl" style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 12 }}>
            团队人均用量(匿名聚合)
          </div>
          <StatRow label="人均检测次数" value={fmtNum(stats.avgRuns)} unit="次/月" />
          <StatRow label="人均 token 消耗" value={fmtNum(stats.avgTokens)} unit="tokens/月" />
          <p
            style={{
              fontSize: 11,
              color: "var(--ink-3)",
              marginTop: 12,
              lineHeight: 1.5,
            }}
          >
            行业参考：Grammarly Business 团队人均周写作约 3,500 字 / 周；
            Notion AI 团队人均月调用约 40–80 次。
          </p>
        </div>

        {/* 卡 3: 用量分布 */}
        <div className="panel" style={{ padding: "20px 24px" }}>
          <div className="lbl" style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 12 }}>
            本月用量分布(分桶 · 隐去身份)
          </div>
          <HBar label="0 次" value={stats.bucket0} max={bucketMax} color="var(--ink-3)" />
          <HBar label="1–5 次" value={stats.bucket1to5} max={bucketMax} color="var(--accent)" />
          <HBar
            label="5+ 次"
            value={stats.bucket5plus}
            max={bucketMax}
            color="var(--accent-2, #10b981)"
          />
          <p
            style={{
              fontSize: 11,
              color: "var(--ink-3)",
              marginTop: 12,
              lineHeight: 1.5,
            }}
          >
            仅显示人数分布,不关联具体用户。
          </p>
        </div>
      </div>
    </div>
  );
}

function Kpi({
  label,
  num,
  sub,
  delta,
}: {
  label: string;
  num: string;
  sub?: string;
  delta?: string;
}) {
  return (
    <div className="kpi">
      <div className="lbl">{label}</div>
      <div className="num tnum">
        {num}
        {sub && <small style={{ marginLeft: 4 }}>{sub}</small>}
      </div>
      {delta && (
        <div className="delta flat">
          <span>{delta}</span>
        </div>
      )}
    </div>
  );
}

function StatRow({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        marginBottom: 8,
      }}
    >
      <span style={{ fontSize: 13, color: "var(--ink-2)" }}>{label}</span>
      <span className="mono tnum" style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>
        {value}
        {unit && (
          <small style={{ marginLeft: 4, fontWeight: 400, fontSize: 11, color: "var(--ink-3)" }}>
            {unit}
          </small>
        )}
      </span>
    </div>
  );
}
