/**
 * /admin/usage — 用量统计 (P5)
 * 聚合 LLMCallTrace 按用户 / 按阶段统计 token 消耗。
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

  return { total30, byStage, byUser, userMap };
}

function fmtNum(n: number | bigint | null | undefined): string {
  if (n === null || n === undefined) return "0";
  return Number(n).toLocaleString();
}

export default async function AdminUsagePage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (session.user.role !== "admin") redirect("/");

  const stats = await loadStats();
  const tIn = Number(stats.total30._sum.tokens_input ?? 0);
  const tOut = Number(stats.total30._sum.tokens_output ?? 0);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">用量统计</h1>
          <p className="page-sub">
            按 AI 通话记录实时聚合 · 近 30 天
          </p>
        </div>
      </div>

      {/* KPI */}
      <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <Kpi label="近 30 天 AI 调用" num={fmtNum(stats.total30._count._all)} sub="次" />
        <Kpi label="近 30 天输入 tokens" num={fmtNum(tIn)} />
        <Kpi label="近 30 天输出 tokens" num={fmtNum(tOut)} />
      </div>

      {/* 按 stage */}
      <div className="section-title" style={{ marginTop: 24 }}>按检测阶段统计(近 30 天)</div>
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
              <tr><td colSpan={4} style={{ textAlign: "center", padding: 32, color: "var(--ink-3)" }}>近 30 天没有数据</td></tr>
            ) : stats.byStage.map((s) => {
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
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(s._count._all)}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(i)}</td>
                  <td className="mono tnum" style={{ textAlign: "right" }}>{fmtNum(o)}</td>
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
            </tr>
          </thead>
          <tbody>
            {stats.byUser.length === 0 ? (
              <tr><td colSpan={4} style={{ textAlign: "center", padding: 32, color: "var(--ink-3)" }}>近 30 天没有数据</td></tr>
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
