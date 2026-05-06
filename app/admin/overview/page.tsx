/**
 * /admin/overview — 业务总览
 * requirePermission: module:overview
 */

import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { Prisma } from "@/lib/generated/prisma";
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
  avgAdoptionRate: number | null;
}

interface IssueTheme {
  title: string;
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
  // 高频问题类型 Top 10
  topThemes: IssueTheme[];
}

async function loadStats(range: TimeRange): Promise<OverviewStats> {
  const { from, prevFrom, now } = getDateRange(range);

  // ── 当期 & 上期 检测量 ──────────────────────────────────────────────────────
  const [currentPeriodRuns, prevPeriodRuns] = await Promise.all([
    db.detectionRun.count({ where: { status: "completed", completed_at: { gte: from, lte: now } } }),
    db.detectionRun.count({ where: { status: "completed", completed_at: { gte: prevFrom, lt: from } } }),
  ]);

  // ── 通过率（需求维度）& 严重度 ──────────────────────────────────────────────
  const sevAgg = await db.$queryRaw<Array<{
    total_reqs: bigint;
    passed_reqs: bigint;
    sum_high: bigint;
    sum_mid: bigint;
    sum_low: bigint;
  }>>`
    SELECT
      COALESCE(SUM(rc.total_reqs), 0)::bigint AS total_reqs,
      COALESCE(SUM(rc.passed_reqs), 0)::bigint AS passed_reqs,
      COALESCE(SUM(dr.high_count), 0)::bigint AS sum_high,
      COALESCE(SUM(dr.mid_count), 0)::bigint AS sum_mid,
      COALESCE(SUM(dr.low_count), 0)::bigint AS sum_low
    FROM "DetectionRun" dr
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*)::bigint AS total_reqs,
        COUNT(*) FILTER (
          WHERE NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(theme->'items') AS item
            WHERE item->>'severity' = 'high'
          )
        )::bigint AS passed_reqs
      FROM jsonb_array_elements(dr.holistic_report->'themes') AS theme
      WHERE theme->>'title' ~ '需求\s*[0-9]+'
    ) rc ON dr.holistic_report IS NOT NULL
    WHERE dr.status = 'completed'
      AND dr.completed_at >= ${from}
      AND dr.completed_at <= ${now}
  `;

  const sevRow = sevAgg[0];
  const totalReqs = Number(sevRow?.total_reqs ?? 0);
  const passedReqs = Number(sevRow?.passed_reqs ?? 0);
  const passRate = totalReqs > 0 ? passedReqs / totalReqs : null;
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

  // ── 每日趋势：按需求维度计算通过率 ─────────────────────────────────────────
  // 使用 D0 holistic_report.themes 中匹配"需求 N:"格式的主题
  // 通过 = 该主题下无 high 级别 item；总数 = 所有需求主题数
  const dailyRows = await db.$queryRaw<Array<{
    day: Date;
    total_reqs: bigint;
    passed_reqs: bigint;
    sum_issues: bigint;
  }>>`
    SELECT
      DATE_TRUNC('day', dr.completed_at) AS day,
      COALESCE(SUM(req_counts.total_reqs), 0)::bigint AS total_reqs,
      COALESCE(SUM(req_counts.passed_reqs), 0)::bigint AS passed_reqs,
      COALESCE(SUM(dr.total_issues), 0)::bigint AS sum_issues
    FROM "DetectionRun" dr
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*)::bigint AS total_reqs,
        COUNT(*) FILTER (
          WHERE NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(theme->'items') AS item
            WHERE item->>'severity' = 'high'
          )
        )::bigint AS passed_reqs
      FROM jsonb_array_elements(dr.holistic_report->'themes') AS theme
      WHERE theme->>'title' ~ '需求\s*[0-9]+'
    ) req_counts ON dr.holistic_report IS NOT NULL
    WHERE dr.status = 'completed'
      AND dr.completed_at >= ${from}
      AND dr.completed_at <= ${now}
    GROUP BY DATE_TRUNC('day', dr.completed_at)
    ORDER BY day ASC
  `;

  const dailyTrend: DailyPoint[] = dailyRows.map((r) => {
    const total = Number(r.total_reqs);
    const passed = Number(r.passed_reqs);
    const issues = Number(r.sum_issues);
    const d = new Date(r.day);
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return {
      date: `${month}-${day}`,
      passRate: total > 0 ? passed / total : 0,
      avgIssues: total > 0 ? issues / total : 0,
      total: passed,
    };
  });

  // ── 用户贡献榜 TOP 10 (含平均采纳率) ────────────────────────────────────────
  const topRows = await db.$queryRaw<Array<{
    name: string | null;
    email: string | null;
    cnt: bigint;
    avg_adoption: number | null;
  }>>`
    SELECT u.name, u.email, COUNT(dr.id)::bigint AS cnt, AVG(dr.adoption_rate) AS avg_adoption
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
    avgAdoptionRate: r.avg_adoption != null ? Number(r.avg_adoption) : null,
  }));

  // ── 高频问题类型 Top 10 (近 200 条 completed runs，应用层聚合) ───────────────
  const recentRuns = await db.detectionRun.findMany({
    where: { status: "completed", holistic_report: { not: Prisma.JsonNull } },
    select: { holistic_report: true },
    orderBy: { completed_at: "desc" },
    take: 200,
  });

  const themeCount = new Map<string, number>();
  for (const run of recentRuns) {
    const report = run.holistic_report as unknown as {
      themes?: Array<{ title?: string; items?: unknown[] }>;
    };
    for (const theme of report?.themes ?? []) {
      const title = theme.title?.trim();
      if (!title || (theme.items?.length ?? 0) === 0) continue;
      themeCount.set(title, (themeCount.get(title) ?? 0) + 1);
    }
  }
  const topThemes: IssueTheme[] = Array.from(themeCount.entries())
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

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
    topThemes,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SVG 折线图 (服务端渲染,无依赖)
// ─────────────────────────────────────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────────────────────────────────────

function fmtPct(n: number | null, digits = 1) {
  return n !== null ? `${(n * 100).toFixed(digits)}%` : "—";
}
function fmtNum(n: number) {
  return n.toLocaleString("zh-CN");
}

function adoptionColor(rate: number | null): string {
  if (rate === null) return "var(--ink-4)";
  if (rate >= 0.8) return "var(--ok)";
  if (rate >= 0.6) return "var(--ink-2)";
  return "var(--high)";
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
  const themeMax = s.topThemes[0]?.count ?? 1;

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
            无需修正问题的需求占比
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
      <div className="at-card" style={{ padding: "20px 24px", marginBottom: 20 }}>
        <div className="at-card-eyebrow" style={{ marginBottom: 4 }}>用户贡献榜</div>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 18 }}>
          TOP {s.topUsers.length} 提交用户
        </div>
        {s.topUsers.length === 0 ? (
          <div style={{ color: "var(--ink-3)", fontSize: 13 }}>当前无数据</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {/* 表头 */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, paddingBottom: 6, borderBottom: "1px solid var(--line-soft, var(--line))" }}>
              <div style={{ width: 20, flexShrink: 0 }} />
              <div style={{ width: 140, fontSize: 10.5, color: "var(--ink-4)", fontFamily: "var(--font-mono)", flexShrink: 0 }}>用户</div>
              <div style={{ flex: 1 }} />
              <div style={{ width: 52, textAlign: "right", fontSize: 10.5, color: "var(--ink-4)", fontFamily: "var(--font-mono)", flexShrink: 0 }}>提交次数</div>
              <div style={{ width: 64, textAlign: "right", fontSize: 10.5, color: "var(--ink-4)", fontFamily: "var(--font-mono)", flexShrink: 0 }}>平均采纳率</div>
            </div>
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
                  <div style={{ width: 64, textAlign: "right", fontSize: 13, fontFamily: "var(--font-mono)", color: adoptionColor(u.avgAdoptionRate), flexShrink: 0 }}>
                    {u.avgAdoptionRate != null ? `${Math.round(u.avgAdoptionRate * 100)}%` : "—"}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── 高频问题类型 Top 10 ─────────────────────────────────────────────────── */}
      <div className="at-card" style={{ padding: "20px 24px" }}>
        <div className="at-card-eyebrow" style={{ marginBottom: 4 }}>高频问题类型</div>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 4 }}>
          Top 10 问题主题
        </div>
        <div style={{ fontSize: 11, color: "var(--ink-4)", fontFamily: "var(--font-mono)", marginBottom: 18 }}>
          近 200 条 completed runs · 应用层聚合 holistic_report.themes
        </div>
        {s.topThemes.length === 0 ? (
          <div style={{ color: "var(--ink-3)", fontSize: 13 }}>当前无数据（需要已完成且含 holistic_report 的检测记录）</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {s.topThemes.map((t, idx) => {
              const barPct = themeMax > 0 ? (t.count / themeMax) * 100 : 0;
              return (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {/* 序号 */}
                  <div style={{
                    width: 22,
                    height: 22,
                    borderRadius: 4,
                    background: idx < 3 ? "var(--terra)" : "var(--paper-3)",
                    color: idx < 3 ? "#fff" : "var(--ink-3)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontFamily: "var(--font-mono)",
                    fontWeight: 600,
                    flexShrink: 0,
                  }}>
                    {idx + 1}
                  </div>
                  {/* 标题 */}
                  <div style={{
                    width: 220,
                    fontSize: 12.5,
                    color: "var(--ink)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }} title={t.title}>
                    {t.title}
                  </div>
                  {/* bar */}
                  <div style={{ flex: 1, background: "var(--paper-3)", borderRadius: 99, height: 8, overflow: "hidden" }}>
                    <div style={{
                      width: `${barPct}%`,
                      height: "100%",
                      background: `linear-gradient(90deg, var(--terra) 0%, var(--accent-soft, var(--terra)) 100%)`,
                      borderRadius: 99,
                      opacity: 0.7 + 0.3 * (barPct / 100),
                    }} />
                  </div>
                  {/* 次数 */}
                  <div style={{
                    width: 52,
                    textAlign: "right",
                    fontSize: 12.5,
                    fontFamily: "var(--font-mono)",
                    color: "var(--ink-2)",
                    flexShrink: 0,
                  }}>
                    {t.count} 次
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
