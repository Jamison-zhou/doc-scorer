/**
 * /admin —— P-1 概览首页 (Server Component, P4 Phase 1 重写)
 *
 * 设计基线:Claude design handoff 的 P-1 (KPI 4 卡 + 30 天趋势 + Top detectors + 系统状态)
 *
 * 数据策略 Phase 1:
 *   - ✅ 真数据:30 天总 run / 活跃用户 / 30 天 LLM 调用 / P50 P95 / 失败率
 *   - ⏸ Mock 占位:采纳率(IssueFeedback 暂无 adopt 字段)、Top detectors 命中
 *     (需聚合 detection_report,Phase 2 跟 P-3 一起做)、系统状态(LLMConfig
 *     未实现,Phase 3 P-6 做完后填)
 *   - sparkline:30 天每日 run 数,真数据
 *
 * 后续 Phase 把 mock 段渐进替换成真聚合。
 */

import { db } from "@/lib/platform/db";

// 概览数据精度不敏感, cache 60s 让切回首页瞬时
export const revalidate = 60;

const THIRTY_DAYS = 30;
const MS_PER_DAY = 86_400_000;

interface DailyCount {
  day: string; // "MM-DD"
  count: number;
}

async function fetchOverview() {
  const now = Date.now();
  const since = new Date(now - THIRTY_DAYS * MS_PER_DAY);
  const sincePrev = new Date(now - 2 * THIRTY_DAYS * MS_PER_DAY);

  const [
    runs30d,
    runsPrev30d,
    activeUsers,
    totalUsers,
    llmCalls30d,
    completedRuns,
    failedRuns,
    runsByDay,
  ] = await Promise.all([
    db.detectionRun.count({ where: { started_at: { gte: since } } }),
    db.detectionRun.count({
      where: { started_at: { gte: sincePrev, lt: since } },
    }),
    db.user.count({ where: { is_active: true } }),
    db.user.count(),
    db.lLMCallTrace.count({ where: { called_at: { gte: since } } }),
    db.detectionRun.findMany({
      where: { status: "completed", started_at: { gte: since }, completed_at: { not: null } },
      select: { started_at: true, completed_at: true },
    }),
    db.detectionRun.count({ where: { status: "failed", started_at: { gte: since } } }),
    db.$queryRaw<{ d: string; n: bigint }[]>`
      SELECT to_char(started_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD') AS d,
             COUNT(*)::bigint AS n
        FROM "DetectionRun"
       WHERE started_at >= ${since}
       GROUP BY 1
       ORDER BY 1 ASC
    `,
  ]);

  // P50 / P95
  const elapsed = completedRuns
    .map((r) => r.completed_at!.getTime() - r.started_at!.getTime())
    .sort((a, b) => a - b);
  const pct = (p: number) => (elapsed.length === 0 ? 0 : elapsed[Math.floor(elapsed.length * p)] ?? 0);
  const p50 = pct(0.5);
  const p95 = pct(0.95);
  const failRate = runs30d > 0 ? (failedRuns / runs30d) * 100 : 0;

  // sparkline: build 30-day padded daily series (newest right)
  const dayMap = new Map(runsByDay.map((r) => [r.d, Number(r.n)]));
  const days: DailyCount[] = [];
  for (let i = THIRTY_DAYS - 1; i >= 0; i--) {
    const d = new Date(now - i * MS_PER_DAY);
    const key = d.toISOString().slice(0, 10);
    const label = `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    days.push({ day: label, count: dayMap.get(key) ?? 0 });
  }

  return {
    runs30d,
    runs30dDelta: runsPrev30d > 0 ? Math.round(((runs30d - runsPrev30d) / runsPrev30d) * 100) : null,
    activeUsers,
    totalUsers,
    llmCalls30d,
    p50,
    p95,
    failRate,
    days,
  };
}

export default async function AdminHome() {
  const data = await fetchOverview();
  const max = Math.max(...data.days.map((d) => d.count), 1);
  const sparkLast13 = data.days.slice(-13).map((d) => d.count);
  const sparkMax = Math.max(...sparkLast13, 1);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">概览</h1>
          <p className="page-sub">近 30 天 · 服务端实时统计</p>
        </div>
        <div className="flex gap8">
          <span className="date-range">
            <span>{data.days[0].day}</span>
            <span className="tilde">~</span>
            <span>{data.days[data.days.length - 1].day}</span>
          </span>
        </div>
      </div>

      {/* KPI cards */}
      <div className="kpi-grid">
        <KpiCard
          label="检测次数"
          num={data.runs30d.toLocaleString()}
          delta={
            data.runs30dDelta == null
              ? "—"
              : `${data.runs30dDelta > 0 ? "+" : ""}${data.runs30dDelta}% · 较上 30 天`
          }
          trend={data.runs30dDelta == null ? "flat" : data.runs30dDelta > 0 ? "up" : data.runs30dDelta < 0 ? "down" : "flat"}
          spark={sparkLast13}
          sparkMax={sparkMax}
        />
        <KpiCard
          label="活跃用户"
          num={String(data.activeUsers)}
          sub={`/ ${data.totalUsers}`}
          delta={`${data.activeUsers} 在用`}
          trend="flat"
          spark={[data.activeUsers]}
          sparkMax={Math.max(data.totalUsers, 1)}
        />
        <KpiCard
          label="LLM 调用"
          num={data.llmCalls30d.toLocaleString()}
          delta="近 30 天合计"
          trend="flat"
          spark={[data.llmCalls30d]}
          sparkMax={Math.max(data.llmCalls30d, 1)}
        />
        <KpiCard
          label="采纳率"
          num="—"
          sub="%"
          delta="待 IssueFeedback 字段扩展"
          trend="flat"
          spark={[]}
          sparkMax={1}
        />
      </div>

      {/* two-col body */}
      <div className="p1-grid">
        <div className="panel">
          <h3>检测次数 · 30 天趋势 <span className="right">每日,服务端实时</span></h3>
          <div className="trend">
            {data.days.map((v, i) => {
              const isToday = i === data.days.length - 1;
              const ratio = v.count / max;
              const isHi = ratio > 0.6;
              return (
                <div
                  key={i}
                  className={`b ${isHi ? "hi" : ""} ${isToday ? "today" : ""}`}
                  style={{ height: `${Math.max(ratio * 100, 3)}%` }}
                  title={`${v.day} · ${v.count} 次`}
                />
              );
            })}
          </div>
          <div className="trend-axis">
            {[0, 7, 14, 21, 29].map((i) => (
              <span key={i}>{data.days[i]?.day ?? "—"}</span>
            ))}
          </div>
          <div
            style={{
              borderTop: "1px solid var(--line)",
              marginTop: 14,
              paddingTop: 12,
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: 14,
            }}
          >
            <MiniMetric label="P50 耗时" value={(data.p50 / 1000).toFixed(1)} unit="s" />
            <MiniMetric label="P95 耗时" value={(data.p95 / 1000).toFixed(1)} unit="s" />
            <MiniMetric label="失败率" value={data.failRate.toFixed(1)} unit="%" />
          </div>
        </div>

        <div className="panel">
          <h3>命中最多的 detector <span className="right">近 30 天</span></h3>
          <MockTopDetectors />
          <div
            style={{
              fontSize: 11.5,
              color: "var(--ink-3)",
              marginTop: 10,
              paddingTop: 10,
              borderTop: "1px solid var(--line)",
            }}
          >
            🚧 排行尚未接入实时聚合(需要遍历 detection_report)。Phase 2 跟运行日志详情一起做。
          </div>
        </div>
      </div>

      <div className="section-title">系统状态</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
        <StatusCard ok title="API 服务" line="服务端实时聚合 · ok" />
        <StatusCard ok title="数据库" line="Postgres · 在线" />
        <StatusCard warn title="LLM 配置" line="P-6 完成后接通真状态" />
      </div>
    </div>
  );
}

/* ---- 子组件 ---- */
function KpiCard({
  label,
  num,
  sub,
  delta,
  trend,
  spark,
  sparkMax,
}: {
  label: string;
  num: string;
  sub?: string;
  delta: string;
  trend: "up" | "down" | "flat";
  spark: number[];
  sparkMax: number;
}) {
  return (
    <div className="kpi">
      <div className="lbl">{label}</div>
      <div className="num tnum">
        {num}
        {sub && <small>{sub}</small>}
      </div>
      <div className={`delta ${trend}`}>
        {trend === "up" && "↑"}
        {trend === "down" && "↓"}
        {trend === "flat" && "·"}
        <span>{delta}</span>
      </div>
      <div className="spark">
        {spark.map((v, idx) => (
          <span
            key={idx}
            className={idx >= spark.length - 3 ? "hi" : ""}
            style={{ height: `${Math.max((v / sparkMax) * 100, 4)}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function MiniMetric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <div className="muted" style={{ fontSize: 11 }}>{label}</div>
      <div className="mono tnum" style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>
        {value}
        <span style={{ fontSize: 11, color: "var(--ink-3)" }}> {unit}</span>
      </div>
    </div>
  );
}

const MOCK_TOP = [
  { id: "D6", name: "设备规格清单", hits: 0, pct: 100 },
  { id: "D2", name: "产品术语对照", hits: 0, pct: 88 },
  { id: "D1", name: "数值一致性", hits: 0, pct: 72 },
  { id: "D3", name: "闭环承诺", hits: 0, pct: 54 },
  { id: "D4", name: "模糊措辞", hits: 0, pct: 38 },
];
function MockTopDetectors() {
  return (
    <>
      {MOCK_TOP.map((d) => (
        <div className="hit-bar-row" key={d.id} style={{ opacity: 0.55 }}>
          <span className="id mono">{d.id}</span>
          <span className="lbl">
            <span>{d.name}</span>
            <span className="bar">
              <span className="fill" style={{ width: `${d.pct}%` }} />
            </span>
          </span>
          <span className="n tnum">—</span>
        </div>
      ))}
    </>
  );
}

function StatusCard({ ok, warn, title, line }: { ok?: boolean; warn?: boolean; title: string; line: string }) {
  const color = ok ? "var(--ok)" : warn ? "var(--warn)" : "var(--ink-3)";
  return (
    <div className="panel" style={{ padding: "12px 14px" }}>
      <div className="flex ac gap8" style={{ marginBottom: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
        <b style={{ fontSize: 12.5 }}>{title}</b>
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>{line}</div>
    </div>
  );
}
