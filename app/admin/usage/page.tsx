/**
 * /admin/usage — 用量与账单 (P5)
 * 聚合 LLMCallTrace 按用户 / 按月统计 token 消耗 + 估算成本。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";

export const dynamic = "force-dynamic";
export const revalidate = 60;

// 占位价格 (¥/1K tokens)。Phase B 加 LLM provider 配置实际价格
const PRICE_PER_1K_INPUT = 0.001;
const PRICE_PER_1K_OUTPUT = 0.002;

// 检测阶段英文 → 中文映射(展示时用)
const STAGE_LABEL: Record<string, string> = {
  extract: "需求拆解",
  d3: "闭环承诺检测",
  d0_holistic: "D0 全文综述",
  requirements_breakdown: "B 级需求清单",
  rewrite: "改写建议",
};

async function loadStats() {
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const since7 = new Date(Date.now() - 7 * 86_400_000);

  // 30 天总量
  const total30 = await db.lLMCallTrace.aggregate({
    where: { called_at: { gte: since30 } },
    _sum: { tokens_input: true, tokens_output: true },
    _count: { _all: true },
  });
  const total7 = await db.lLMCallTrace.aggregate({
    where: { called_at: { gte: since7 } },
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

  // 按用户 (通过 run 关联) — 30 天
  // group by 走不通跨表,改用 raw query
  const byUser = await db.$queryRaw<Array<{ user_id: string; calls: bigint; tokens_in: bigint; tokens_out: bigint }>>`
    SELECT r.user_id, COUNT(*)::bigint AS calls,
           SUM(t.tokens_input)::bigint AS tokens_in,
           SUM(t.tokens_output)::bigint AS tokens_out
      FROM "LLMCallTrace" t
      JOIN "DetectionRun" r ON r.id = t.run_id
     WHERE t.called_at >= ${since30}
     GROUP BY r.user_id
     ORDER BY tokens_in DESC NULLS LAST
     LIMIT 50
  `;
  const userIds = byUser.map((u) => u.user_id);
  const users = await db.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true, email: true },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  return { total30, total7, byStage, byUser, userMap };
}

function fmtNum(n: number | bigint | null | undefined): string {
  if (n === null || n === undefined) return "0";
  return Number(n).toLocaleString();
}
function estCost(input: number, output: number): string {
  const c = (input / 1000) * PRICE_PER_1K_INPUT + (output / 1000) * PRICE_PER_1K_OUTPUT;
  return c < 0.01 ? "< ¥0.01" : `¥${c.toFixed(2)}`;
}

export default async function AdminUsagePage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (session.user.role !== "admin") redirect("/");

  const stats = await loadStats();
  const tIn = Number(stats.total30._sum.tokens_input ?? 0);
  const tOut = Number(stats.total30._sum.tokens_output ?? 0);
  const tIn7 = Number(stats.total7._sum.tokens_input ?? 0);
  const tOut7 = Number(stats.total7._sum.tokens_output ?? 0);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">用量与账单</h1>
          <p className="page-sub">
            按 AI 通话记录实时聚合 · 估算单价 ¥{PRICE_PER_1K_INPUT}/1K 输入 tokens(模型计费单位)+ ¥{PRICE_PER_1K_OUTPUT}/1K 输出 tokens
          </p>
        </div>
      </div>

      {/* KPI */}
      <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
        <Kpi label="近 30 天 AI 调用" num={fmtNum(stats.total30._count._all)} sub="次" />
        <Kpi label="近 30 天输入 tokens" num={fmtNum(tIn)} sub="估算 ¥" delta={estCost(tIn, 0)} />
        <Kpi label="近 30 天输出 tokens" num={fmtNum(tOut)} sub="估算 ¥" delta={estCost(0, tOut)} />
        <Kpi label="近 30 天总成本(估算)" num={estCost(tIn, tOut)} sub={`近 7 天 ${estCost(tIn7, tOut7)}`} />
      </div>

      {/* 按 stage */}
      <div className="section-title" style={{ marginTop: 24 }}>按检测阶段统计(近 30 天)</div>
      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>阶段</th>
              <th style={{ textAlign: "right" }}>调用次数</th>
              <th style={{ textAlign: "right" }}>输入 tokens</th>
              <th style={{ textAlign: "right" }}>输出 tokens</th>
              <th style={{ textAlign: "right" }}>估算成本</th>
            </tr>
          </thead>
          <tbody>
            {stats.byStage.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: "center", padding: 32, color: "var(--ink-3)" }}>近 30 天没有数据</td></tr>
            ) : stats.byStage.map((s) => {
              const i = Number(s._sum.tokens_input ?? 0);
              const o = Number(s._sum.tokens_output ?? 0);
              return (
                <tr key={s.stage}>
                  <td>
                    <span>{STAGE_LABEL[s.stage] ?? s.stage}</span>
                    <code className="mono muted-2" style={{ fontSize: 10.5, marginLeft: 6 }}>({s.stage})</code>
                  </td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(s._count._all)}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(i)}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(o)}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{estCost(i, o)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 按用户 */}
      <div className="section-title" style={{ marginTop: 24 }}>按用户排名 · Top 50(近 30 天)</div>
      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>用户</th>
              <th style={{ textAlign: "right" }}>调用次数</th>
              <th style={{ textAlign: "right" }}>输入 tokens</th>
              <th style={{ textAlign: "right" }}>输出 tokens</th>
              <th style={{ textAlign: "right" }}>估算成本</th>
            </tr>
          </thead>
          <tbody>
            {stats.byUser.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: "center", padding: 32, color: "var(--ink-3)" }}>近 30 天没有数据</td></tr>
            ) : stats.byUser.map((u) => {
              const user = stats.userMap.get(u.user_id);
              const i = Number(u.tokens_in ?? 0);
              const o = Number(u.tokens_out ?? 0);
              return (
                <tr key={u.user_id}>
                  <td>{user ? <><b>{user.name}</b> <span className="muted-2" style={{ fontSize: 11 }}>{user.email}</span></> : <span className="mono">{u.user_id.slice(0, 12)}</span>}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(u.calls)}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(i)}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(o)}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{estCost(i, o)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Kpi({ label, num, sub, delta }: { label: string; num: string; sub?: string; delta?: string }) {
  return (
    <div className="kpi">
      <div className="lbl">{label}</div>
      <div className="num tnum">{num}{sub && <small style={{ marginLeft: 4 }}>{sub}</small>}</div>
      {delta && <div className="delta flat"><span>{delta}</span></div>}
    </div>
  );
}
