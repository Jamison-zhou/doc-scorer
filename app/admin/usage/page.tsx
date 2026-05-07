/**
 * /admin/usage — 用量统计 (P5)
 * 聚合 LLMCallTrace 按阶段统计 token 消耗 + 团队匿名聚合。
 * 不展示任何具体用户名或排名。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { TokenTrendChartClient } from "./TokenTrendChartClient";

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

  // 近 30 天每日 token 用量（输入 + 输出）
  const dailyTokenRows = await db.$queryRaw<Array<{
    day: string;
    t_in: bigint;
    t_out: bigint;
  }>>`
    SELECT
      to_char(called_at AT TIME ZONE 'Asia/Shanghai', 'MM-DD') AS day,
      COALESCE(SUM(tokens_input), 0)::bigint AS t_in,
      COALESCE(SUM(tokens_output), 0)::bigint AS t_out
    FROM "LLMCallTrace"
    WHERE called_at >= ${since30}
    GROUP BY to_char(called_at AT TIME ZONE 'Asia/Shanghai', 'MM-DD'),
             date_trunc('day', called_at AT TIME ZONE 'Asia/Shanghai')
    ORDER BY date_trunc('day', called_at AT TIME ZONE 'Asia/Shanghai') ASC
  `;
  const dailyTokens = dailyTokenRows.map((r) => ({
    day: r.day,
    tIn: Number(r.t_in),
    tOut: Number(r.t_out),
  }));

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
    dailyTokens,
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
  color = "var(--terra)",
}: {
  label: string;
  value: number;
  max: number;
  color?: string;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <div style={{ width: 52, fontSize: 12, color: "var(--ink-3)", flexShrink: 0, fontFamily: "var(--font-mono)" }}>
        {label}
      </div>
      <div
        style={{
          flex: 1,
          background: "var(--paper-3)",
          borderRadius: 99,
          height: 8,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: color,
            borderRadius: 99,
            transition: "width 0.3s",
          }}
        />
      </div>
      <div
        className="mono tnum"
        style={{ width: 28, textAlign: "right", fontSize: 13, color: "var(--ink)", fontFamily: "var(--font-display)" }}
      >
        {value}
      </div>
    </div>
  );
}

export default async function AdminUsagePage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:usage")) redirect("/");

  const stats = await loadStats();
  const tIn = Number(stats.total30._sum.tokens_input ?? 0);
  const tOut = Number(stats.total30._sum.tokens_output ?? 0);

  const bucketMax = Math.max(stats.bucket0, stats.bucket1to5, stats.bucket5plus, 1);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 用量统计</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>用量统计</h1>
          <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>团队聚合用量 · 个人维度数据私有不公开</p>
        </div>
      </div>

      {/* KPI strip — Atelier style */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 22 }}>
        {[
          { label: "近 30 天 AI 调用", num: fmtNum(stats.total30._count._all), unit: "次", color: "var(--terra)" },
          { label: "近 30 天输入 tokens", num: fmtNum(tIn), unit: "", color: "var(--ink)" },
          { label: "近 30 天输出 tokens", num: fmtNum(tOut), unit: "", color: "var(--ink)" },
        ].map((k) => (
          <div key={k.label} className="at-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="at-card-eyebrow">{k.label}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 44, lineHeight: 1, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: k.color }}>
              {k.num}
              {k.unit && <span style={{ fontSize: 16, color: "var(--ink-3)", marginLeft: 4, fontStyle: "italic" }}>{k.unit}</span>}
            </div>
          </div>
        ))}
      </div>

      {/* usage area chart (SVG) */}
      <div className="at-card" style={{ padding: "22px 26px 16px", marginBottom: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
          <div>
            <div className="at-card-eyebrow">TOKENS · 近 30 天用量趋势</div>
            {(() => {
              const d = stats.dailyTokens;
              const totalIn = d.reduce((s, p) => s + p.tIn, 0);
              const totalOut = d.reduce((s, p) => s + p.tOut, 0);
              const outPct = totalIn + totalOut > 0 ? Math.round(totalOut / (totalIn + totalOut) * 100) : 30;
              return (
                <div style={{ fontFamily: "var(--font-display)", fontSize: 22, marginTop: 4 }}>
                  输入为主，输出占 <em style={{ color: "var(--terra)", fontStyle: "italic" }}>~{outPct}%</em>
                </div>
              );
            })()}
          </div>
          <div style={{ display: "flex", gap: 14, alignItems: "center", fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>
            <span><i style={{ display: "inline-block", width: 8, height: 8, background: "var(--terra)", borderRadius: 99, marginRight: 6, verticalAlign: "middle" }} /> 输入</span>
            <span><i style={{ display: "inline-block", width: 8, height: 8, background: "var(--ink-4)", borderRadius: 99, marginRight: 6, verticalAlign: "middle" }} /> 输出</span>
          </div>
        </div>
        <TokenTrendChartClient points={stats.dailyTokens} />
      </div>

      {/* 按 stage */}
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>按检测阶段统计(近 30 天)</span>
      </div>
      <div className="at-card table-wrap" style={{ padding: 0, overflow: "hidden", marginBottom: 22 }}>
        <table className="at-tbl tbl">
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
                <td colSpan={4} style={{ textAlign: "center", padding: 32, color: "var(--ink-3)" }}>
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
                      <div style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 400, color: "var(--ink)" }}>
                        {meta?.name ?? s.stage}
                      </div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", marginTop: 2 }}>
                        {meta?.hint ?? ""}
                      </div>
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 13 }}>
                      {fmtNum(s._count._all)}
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 13 }}>
                      {fmtNum(i)}
                    </td>
                    <td className="mono tnum" style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 13 }}>
                      {fmtNum(o)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* deckle */}
      <div className="at-deckle"><span className="at-deckle-ico">✦</span></div>

      {/* ── 团队聚合卡 ── */}
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>团队聚合(本月 · 匿名)</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, alignItems: "start" }}>
        {/* 卡 1: 规模与活跃 */}
        <div className="at-card" style={{ padding: "20px 24px" }}>
          <div className="at-card-eyebrow">团队规模与活跃</div>
          <StatRow label="总注册用户" value={fmtNum(stats.totalUsers)} unit="人" />
          <StatRow label="本月活跃用户" value={fmtNum(stats.activeUsers)} unit="人" />
          <p style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 12, lineHeight: 1.5, fontFamily: "var(--font-mono)" }}>
            活跃 = 本月有至少 1 次检测记录；不显示具体姓名。
          </p>
        </div>

        {/* 卡 2: 人均用量 */}
        <div className="at-card" style={{ padding: "20px 24px" }}>
          <div className="at-card-eyebrow">团队人均用量(匿名聚合)</div>
          <StatRow label="人均检测次数" value={fmtNum(stats.avgRuns)} unit="次/月" />
          <StatRow label="人均 token 消耗" value={fmtNum(stats.avgTokens)} unit="tokens/月" />
          <p style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 12, lineHeight: 1.5, fontFamily: "var(--font-mono)" }}>
            行业参考：Grammarly Business 团队人均周写作约 3,500 字 / 周；
            Notion AI 团队人均月调用约 40–80 次。
          </p>
        </div>

        {/* 卡 3: 用量分布 */}
        <div className="at-card" style={{ padding: "20px 24px" }}>
          <div className="at-card-eyebrow">本月用量分布(分桶 · 隐去身份)</div>
          <HBar label="0 次" value={stats.bucket0} max={bucketMax} color="var(--ink-4)" />
          <HBar label="1–5 次" value={stats.bucket1to5} max={bucketMax} color="var(--terra)" />
          <HBar label="5+ 次" value={stats.bucket5plus} max={bucketMax} color="var(--sage)" />
          <p style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 12, lineHeight: 1.5, fontFamily: "var(--font-mono)" }}>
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
        marginBottom: 10,
        paddingBottom: 8,
        borderBottom: "1px solid var(--line)",
      }}
    >
      <span style={{ fontSize: 12.5, color: "var(--ink-2)" }}>{label}</span>
      <span style={{ fontFamily: "var(--font-display)", fontSize: 22, lineHeight: 1, fontVariantNumeric: "tabular-nums", color: "var(--terra)" }}>
        {value}
        {unit && (
          <small style={{ marginLeft: 4, fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
            {unit}
          </small>
        )}
      </span>
    </div>
  );
}
