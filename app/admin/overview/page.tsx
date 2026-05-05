/**
 * /admin/overview — 业务总览
 * requirePermission: module:overview
 */

import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { TimeRangePicker } from "./_stubs";
import { TrendLineChartClient } from "./TrendLineChartClient";

export const dynamic = "force-dynamic";

// ─────────────────────────────────────────────────────────────────────────────
// 时间范围
// ─────────────────────────────────────────────────────────────────────────────

type TimeRange = "week" | "month" | "quarter";

function getDateRange(range: TimeRange) {
  const now = new Date();
  let from: Date;
  let prevFrom: Date;

  if (range === "week") {
    // 本周一 00:00
    const day = now.getDay() === 0 ? 6 : now.getDay() - 1;
    from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day);
    prevFrom = new Date(from.getTime() - 7 * 86_400_000);
  } else if (range === "quarter") {
    // 本季度第一天
    const q = Math.floor(now.getMonth() / 3);
    from = new Date(now.getFullYear(), q * 3, 1);
    prevFrom = new Date(now.getFullYear(), q * 3 - 3, 1);
  } else {
    // 本月 1 号 00:00
    from = new Date(now.getFullYear(), now.getMonth(), 1);
    prevFrom = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  }

  return { from, prevFrom, now };
}

// ─────────────────────────────────────────────────────────────────────────────
// 数据加载
// ─────────────────────────────────────────────────────────────────────────────

interface DailyPoint {
  date: string;       // "05-01"
  passRate: number;   // 0~1
  avgIssues: number;  // 平均问题数/需求
  total: number;
}

interface TopUser {
  name: string;
  email: string;
  count: number;
}

interface OverviewStats {
  // KPI
  passRate: number | null;
  avgSubmissionsPerUser: number | null;
  recheckRate: number | null;
  currentPeriodRuns: number;
  prevPeriodRuns: number;
  // 折线图
  dailyTrend: DailyPoint[];
  // 严重度分布
  totalHigh: number;
  totalMid: number;
  totalLow: number;
  // 用户贡献榜
  topUsers: TopUser[];
}

async function loadStats(range: TimeRange): Promise<OverviewStats> {
  const { from, prevFrom, now } = getDateRange(range);

  // ── 当期 & 上期 检测量 ──────────────────────────────────────────────────────
  const [currentPeriodRuns, prevPeriodRuns] = await Promise.all([
    db.detectionRun.count({ where: { status: "completed", completed_at: { gte: from, lte: now } } }),
    db.detectionRun.count({ where: { status: "completed", completed_at: { gte: prevFrom, lt: from } } }),
  ]);

  // ── 通过率 & 严重度 ─────────────────────────────────────────────────────────
  const sevAgg = await db.$queryRaw<Array<{
    total: bigint;
    passed: bigint;
    sum_high: bigint;
    sum_mid: bigint;
    sum_low: bigint;
  }>>`
    SELECT
      COUNT(*)::bigint AS total,
      COUNT(*) FILTER (WHERE high_count = 0)::bigint AS passed,
      COALESCE(SUM(high_count), 0)::bigint AS sum_high,
      COALESCE(SUM(mid_count), 0)::bigint AS sum_mid,
      COALESCE(SUM(low_count), 0)::bigint AS sum_low
    FROM "DetectionRun"
    WHERE status = 'completed'
      AND completed_at >= ${from}
      AND completed_at <= ${now}
  `;

  const sevRow = sevAgg[0];
  const total = Number(sevRow?.total ?? 0);
  const passed = Number(sevRow?.passed ?? 0);
  const passRate = total > 0 ? passed / total : null;
  const totalHigh = Number(sevRow?.sum_high ?? 0);
  const totalMid = Number(sevRow?.sum_mid ?? 0);
  const totalLow = Number(sevRow?.sum_low ?? 0);

  // ── 人均提交次数 ────────────────────────────────────────────────────────────
  const activeUserRows = await db.$queryRaw<Array<{ cnt: bigint }>>`
    SELECT COUNT(DISTINCT user_id)::bigint AS cnt
    FROM "DetectionRun"
    WHERE status = 'completed'
      AND completed_at >= ${from}
      AND completed_at <= ${now}
  `;
  const activeUsers = Number(activeUserRows[0]?.cnt ?? 0);
  const avgSubmissionsPerUser = activeUsers > 0 ? currentPeriodRuns / activeUsers : null;

  // ── 复检率 (同 user+filename 提交 >1 次) ────────────────────────────────────
  const recheckRows = await db.$queryRaw<Array<{ total_pairs: bigint; recheck_pairs: bigint }>>`
    SELECT
      COUNT(DISTINCT (dr.user_id, f.filename))::bigint AS total_pairs,
      COUNT(DISTINCT CASE WHEN pair_count > 1 THEN (dr.user_id, f.filename) END)::bigint AS recheck_pairs
    FROM "DetectionRun" dr
    JOIN "UploadedFile" f ON f.id = dr.file_id
    JOIN (
      SELECT dr2.user_id, f2.filename, COUNT(*)::bigint AS pair_count
      FROM "DetectionRun" dr2
      JOIN "UploadedFile" f2 ON f2.id = dr2.file_id
      WHERE dr2.status = 'completed'
        AND dr2.completed_at >= ${from}
        AND dr2.completed_at <= ${now}
      GROUP BY dr2.user_id, f2.filename
    ) sub ON sub.user_id = dr.user_id AND sub.filename = f.filename
    WHERE dr.status = 'completed'
      AND dr.completed_at >= ${from}
      AND dr.completed_at <= ${now}
  `;
  const recheckRow = recheckRows[0];
  const totalPairs = Number(recheckRow?.total_pairs ?? 0);
  const recheckPairs = Number(recheckRow?.recheck_pairs ?? 0);
  const recheckRate = totalPairs > 0 ? recheckPairs / totalPairs : null;

  // ── 每日趋势 (通过率 + 每份文档平均问题数/需求数) ────────────────────────────
  const dailyRows = await db.$queryRaw<Array<{
    day: Date;
    total: bigint;
    passed: bigint;
    sum_issues: bigint;
    sum_reqs: bigint;
  }>>`
    SELECT
      DATE_TRUNC('day', completed_at) AS day,
      COUNT(*)::bigint AS total,
      COUNT(*) FILTER (WHERE high_count = 0)::bigint AS passed,
      COALESCE(SUM(total_issues), 0)::bigint AS sum_issues,
      COALESCE(SUM(jsonb_array_length(detection_report->'requirement_groups')), 0)::bigint AS sum_reqs
    FROM "DetectionRun"
    WHERE status = 'completed'
      AND completed_at >= ${from}
      AND completed_at <= ${now}
    GROUP BY DATE_TRUNC('day', completed_at)
    ORDER BY day ASC
  `;

  const dailyTrend: DailyPoint[] = dailyRows.map((r) => {
    const t = Number(r.total);
    const p = Number(r.passed);
    const issues = Number(r.sum_issues);
    const reqs = Number(r.sum_reqs);
    const d = new Date(r.day);
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return {
      date: `${month}-${day}`,
      passRate: t > 0 ? p / t : 0,
      avgIssues: reqs > 0 ? issues / reqs : 0,
      total: t,
    };
  });

  // ── 用户贡献榜 TOP 10 ────────────────────────────────────────────────────────
  const topRows = await db.$queryRaw<Array<{ name: string | null; email: string | null; cnt: bigint }>>`
    SELECT u.name, u.email, COUNT(dr.id)::bigint AS cnt
    FROM "DetectionRun" dr
    JOIN "User" u ON u.id = dr.user_id
    WHERE dr.status = 'completed'
      AND dr.completed_at >= ${from}
      AND dr.completed_at <= ${now}
    GROUP BY u.id, u.name, u.email
    ORDER BY cnt DESC
    LIMIT 10
  `;
  const topUsers: TopUser[] = topRows.map((r) => ({
    name: r.name ?? r.email ?? "—",
    email: r.email ?? "",
    count: Number(r.cnt),
  }));

  return {
    passRate,
    avgSubmissionsPerUser,
    recheckRate,
    currentPeriodRuns,
    prevPeriodRuns,
    dailyTrend,
    totalHigh,
    totalMid,
    totalLow,
    topUsers,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SVG 折线图 (服务端渲染,无依赖)
// ─────────────────────────────────────────────────────────────────────────────

function TrendLineChart({ points }: { points: DailyPoint[] }) {
  const W = 560;
  const H = 140;
  const PAD = { top: 12, right: 8, bottom: 28, left: 36 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  if (points.length < 2) {
    return (
      <div style={{ height: H, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)", fontSize: 13 }}>
        数据不足，暂无趋势
      </div>
    );
  }

  const n = points.length;
  const xOf = (i: number) => PAD.left + (i / (n - 1)) * innerW;

  // 通过率折线 (0~1 → y)
  const passY = (v: number) => PAD.top + (1 - v) * innerH;
  const passPoints = points.map((p, i) => `${xOf(i)},${passY(p.passRate)}`).join(" ");
  const passArea = [
    `M ${xOf(0)} ${passY(points[0].passRate)}`,
    ...points.slice(1).map((p, i) => `L ${xOf(i + 1)} ${passY(p.passRate)}`),
    `L ${xOf(n - 1)} ${H - PAD.bottom}`,
    `L ${xOf(0)} ${H - PAD.bottom}`,
    "Z",
  ].join(" ");

  // 平均问题数折线 (右轴)
  const maxIssues = Math.max(...points.map((p) => p.avgIssues), 1);
  const issueY = (v: number) => PAD.top + (1 - v / maxIssues) * innerH;
  const issuePoints = points.map((p, i) => `${xOf(i)},${issueY(p.avgIssues)}`).join(" ");

  // X 轴刻度 (最多 7 个)
  const tickStep = Math.max(1, Math.floor(n / 6));
  const xTicks = points
    .map((p, i) => ({ i, label: p.date }))
    .filter((_, i) => i % tickStep === 0 || i === n - 1);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}>
      <defs>
        <linearGradient id="pass-area-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="oklch(0.55 0.16 35 / 0.20)" />
          <stop offset="100%" stopColor="oklch(0.55 0.16 35 / 0)" />
        </linearGradient>
      </defs>

      {/* Y 轴格线 (25% 50% 75% 100%) */}
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line
            x1={PAD.left} y1={passY(v)}
            x2={W - PAD.right} y2={passY(v)}
            stroke="var(--line)" strokeWidth={0.6} strokeDasharray="3 3"
          />
          <text x={PAD.left - 4} y={passY(v) + 3.5} textAnchor="end"
            fontSize={9} fill="var(--ink-4)" fontFamily="var(--font-mono)">
            {v * 100}%
          </text>
        </g>
      ))}

      {/* 通过率填充区域 */}
      <path d={passArea} fill="url(#pass-area-grad)" />

      {/* 通过率折线 */}
      <polyline points={passPoints} fill="none" stroke="var(--terra)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

      {/* 平均问题数折线 (虚线) */}
      <polyline points={issuePoints} fill="none" stroke="var(--ink-3)" strokeWidth={1.5}
        strokeDasharray="4 3" strokeLinejoin="round" strokeLinecap="round" />

      {/* X 轴刻度 */}
      {xTicks.map(({ i, label }) => (
        <text key={i} x={xOf(i)} y={H - PAD.bottom + 14} textAnchor="middle"
          fontSize={9} fill="var(--ink-4)" fontFamily="var(--font-mono)">
          {label}
        </text>
      ))}

      {/* 数据点 (通过率) */}
      {points.map((p, i) => (
        <circle key={i} cx={xOf(i)} cy={passY(p.passRate)} r={2.5}
          fill="var(--terra)" stroke="var(--paper)" strokeWidth={1} />
      ))}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────────────────────────────────────

function fmtPct(n: number | null, digits = 1) {
  return n !== null ? `${(n * 100).toFixed(digits)}%` : "—";
}
function fmtNum(n: number) {
  return n.toLocaleString("zh-CN");
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: { range?: string };
}) {
  const auth = await requirePermission("module:overview");
  if (!auth.ok) redirect("/");

  const range: TimeRange =
    searchParams.range === "week" ? "week"
    : searchParams.range === "quarter" ? "quarter"
    : "month";

  const s = await loadStats(range);

  const periodDelta =
    s.prevPeriodRuns > 0
      ? ((s.currentPeriodRuns - s.prevPeriodRuns) / s.prevPeriodRuns) * 100
      : null;

  const sevTotal = s.totalHigh + s.totalMid + s.totalLow;

  const topMax = s.topUsers[0]?.count ?? 1;

  return (
    <div className="page">
      {/* 页头 */}
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 业务总览</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>
            业务总览
          </h1>
          <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>
            文档质量 · 团队效能 · 行为分析
          </p>
        </div>
        <TimeRangePicker current={range} />
      </div>

      {/* ── KPI 卡片 ──────────────────────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 20 }}>
        {/* 文档通过率 */}
        <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="at-card-eyebrow">一次通过率</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 44, lineHeight: 1, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: "var(--terra)" }}>
            {fmtPct(s.passRate)}
          </div>
          <div style={{ fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
            无需修正问题的文档占比
          </div>
        </div>

        {/* 人均提交次数 */}
        <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="at-card-eyebrow">人均提交次数</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 44, lineHeight: 1, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: "var(--ink)" }}>
            {s.avgSubmissionsPerUser !== null ? s.avgSubmissionsPerUser.toFixed(1) : "—"}
            <span style={{ fontSize: 16, color: "var(--ink-3)", marginLeft: 4, fontStyle: "italic" }}>次</span>
          </div>
          <div style={{ fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
            活跃用户平均
          </div>
        </div>

        {/* 复检率 */}
        <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="at-card-eyebrow">复检率</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 44, lineHeight: 1, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: "var(--ink)" }}>
            {fmtPct(s.recheckRate)}
          </div>
          <div style={{ fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
            同一文件提交 &gt;1 次的比例
          </div>
        </div>

        {/* 当期检测量 vs 上期 */}
        <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="at-card-eyebrow">
            {range === "week" ? "本周" : range === "quarter" ? "本季度" : "本月"}检测量
          </div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 44, lineHeight: 1, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: "var(--ink)" }}>
            {fmtNum(s.currentPeriodRuns)}
            <span style={{ fontSize: 16, color: "var(--ink-3)", marginLeft: 4, fontStyle: "italic" }}>次</span>
          </div>
          {periodDelta !== null && (
            <div style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: periodDelta >= 0 ? "var(--ok)" : "var(--high)" }}>
              vs 上期 {periodDelta >= 0 ? "+" : ""}{periodDelta.toFixed(1)}%
              <span style={{ color: "var(--ink-3)", marginLeft: 6 }}>({fmtNum(s.prevPeriodRuns)} 次)</span>
            </div>
          )}
        </div>
      </div>

      {/* ── 趋势折线图 + 严重度分布 ────────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 14, marginBottom: 20 }}>

        {/* 文档质量趋势 */}
        <div className="at-card" style={{ padding: "20px 24px 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
            <div>
              <div className="at-card-eyebrow">文档质量趋势</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginTop: 4 }}>
                通过率 & 平均问题数/需求
              </div>
            </div>
            <div style={{ display: "flex", gap: 14, alignItems: "center", fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)" }}>
              <span>
                <i style={{ display: "inline-block", width: 8, height: 2, background: "var(--terra)", marginRight: 5, verticalAlign: "middle" }} />
                通过率
              </span>
              <span>
                <i style={{ display: "inline-block", width: 12, height: 0, borderTop: "1.5px dashed var(--ink-3)", marginRight: 5, verticalAlign: "middle" }} />
                问题数/需求
              </span>
            </div>
          </div>
          <TrendLineChartClient points={s.dailyTrend} />
        </div>

        {/* 问题严重度分布 */}
        <div className="at-card" style={{ padding: "20px 24px" }}>
          <div className="at-card-eyebrow" style={{ marginBottom: 4 }}>问题严重度分布</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 18 }}>
            共 {fmtNum(sevTotal)} 条问题
          </div>
          {sevTotal === 0 ? (
            <div style={{ color: "var(--ink-3)", fontSize: 13 }}>当前无数据</div>
          ) : (
            [
              { label: "需修正", value: s.totalHigh, color: "var(--high)" },
              { label: "建议修改", value: s.totalMid, color: "var(--warn)" },
              { label: "可优化", value: s.totalLow, color: "var(--ink-4)" },
            ].map(({ label, value, color }) => {
              const pct = sevTotal > 0 ? Math.round((value / sevTotal) * 100) : 0;
              return (
                <div key={label} style={{ marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5, color: "var(--ink-2)" }}>
                    <span>{label}</span>
                    <span style={{ fontFamily: "var(--font-mono)" }}>{fmtNum(value)} 条 · {pct}%</span>
                  </div>
                  <div style={{ background: "var(--paper-3)", borderRadius: 99, height: 8, overflow: "hidden" }}>
                    <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 99, transition: "width 0.4s" }} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ── 用户贡献榜 ──────────────────────────────────────────────────────────── */}
      <div className="at-card" style={{ padding: "20px 24px" }}>
        <div className="at-card-eyebrow" style={{ marginBottom: 4 }}>用户贡献榜</div>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 18 }}>
          TOP {s.topUsers.length} 提交用户
        </div>
        {s.topUsers.length === 0 ? (
          <div style={{ color: "var(--ink-3)", fontSize: 13 }}>当前无数据</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {s.topUsers.map((u, i) => {
              const pct = topMax > 0 ? Math.round((u.count / topMax) * 100) : 0;
              return (
                <div key={u.email} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 20, textAlign: "right", fontSize: 11, color: "var(--ink-4)", fontFamily: "var(--font-mono)", flexShrink: 0 }}>
                    {i + 1}
                  </div>
                  <div style={{ width: 140, fontSize: 13, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flexShrink: 0 }}>
                    {u.name}
                  </div>
                  <div style={{ flex: 1, background: "var(--paper-3)", borderRadius: 99, height: 8, overflow: "hidden" }}>
                    <div style={{ width: `${pct}%`, height: "100%", background: i === 0 ? "var(--terra)" : "var(--ink-3)", borderRadius: 99 }} />
                  </div>
                  <div style={{ width: 52, textAlign: "right", fontSize: 13, fontFamily: "var(--font-mono)", color: "var(--ink)", flexShrink: 0 }}>
                    {fmtNum(u.count)} 次
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
