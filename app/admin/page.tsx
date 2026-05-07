/**
 * /admin —— P-1 概览首页 (Server Component)
 *
 * 数据窗口: URL ?range=xxx (默认 month) + ?region=xxx (可选大区过滤)
 * 对比:上月同窗口 → 算环比
 *
 * searchParams 驱动:RegionFilter / TimeRangePicker 改 URL → Next.js 重跑本页
 */

import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { resolveDateRange, type RangePreset } from "@/lib/platform/dateRange";
import { OverviewFilters } from "@/components/admin/OverviewFilters";
import { ThroughputChartClient } from "./ThroughputChartClient";
import type { Session } from "next-auth";

// 用了 searchParams → 必须 dynamic
export const dynamic = "force-dynamic";

interface DailyCount {
  day: string; // "MM-DD"
  count: number;
}

const VALID_PRESETS: RangePreset[] = ["week", "month", "quarter", "year", "custom"];

/**
 * 解析 searchParams 得到数据窗口边界。
 * 默认 "month" — 本月 1 日 00:00 至现在。
 */
function resolveWindow(params: Record<string, string | string[] | undefined>): {
  monthStart: Date;
  monthEnd: Date;
  prevMonthStart: Date;
  prevMonthEnd: Date;
  monthLabel: string;
  daysInMonth: number;
  year: number;
  month: number;
  preset: RangePreset;
} {
  const rawPreset = (Array.isArray(params.range) ? params.range[0] : params.range) ?? "month";
  const preset: RangePreset = VALID_PRESETS.includes(rawPreset as RangePreset)
    ? (rawPreset as RangePreset)
    : "month";

  let monthStart: Date;
  let monthEnd: Date;

  if (preset === "custom") {
    const startStr = (Array.isArray(params.start) ? params.start[0] : params.start) ?? "";
    const endStr = (Array.isArray(params.end) ? params.end[0] : params.end) ?? "";
    monthStart = startStr ? new Date(startStr) : resolveDateRange("month").start;
    monthEnd = endStr ? new Date(endStr) : new Date();
  } else {
    const resolved = resolveDateRange(preset);
    monthStart = resolved.start;
    monthEnd = resolved.end;
  }

  // 上一同等时间窗口 (用于环比):偏移一个周期
  const windowMs = monthEnd.getTime() - monthStart.getTime();
  const prevMonthStart = new Date(monthStart.getTime() - windowMs);
  const prevMonthEnd = monthStart;

  // 日历维度 (仅用于趋势柱状图 X 轴)
  const SH_OFFSET_MS = 8 * 60 * 60 * 1000;
  const shView = new Date(monthStart.getTime() + SH_OFFSET_MS);
  const year = shView.getUTCFullYear();
  const month0 = shView.getUTCMonth(); // 0-11
  const daysInMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const month = month0 + 1;
  const monthLabel = `${year}-${String(month).padStart(2, "0")}`;

  return { monthStart, monthEnd, prevMonthStart, prevMonthEnd, monthLabel, daysInMonth, year, month, preset };
}

async function fetchOverview(params: Record<string, string | string[] | undefined>) {
  const { monthStart, monthEnd, prevMonthStart, prevMonthEnd, monthLabel, daysInMonth, year, month, preset } =
    resolveWindow(params);

  // region 过滤 (可选)
  const rawRegion = Array.isArray(params.region) ? params.region[0] : params.region;
  const regionFilter = rawRegion?.trim() || undefined;

  const [
    runsMonth,
    runsPrevMonth,
    activeUsers,
    totalUsers,
    llmCallsMonth,
    completedRuns,
    failedRuns,
    runsByDay,
    activeLLM,
    lastLLMCall,
  ] = await Promise.all([
    db.detectionRun.count({ where: { started_at: { gte: monthStart, lt: monthEnd } } }),
    db.detectionRun.count({ where: { started_at: { gte: prevMonthStart, lt: prevMonthEnd } } }),
    db.user.count({ where: { is_active: true } }),
    db.user.count(),
    db.lLMCallTrace.count({ where: { called_at: { gte: monthStart, lt: monthEnd } } }),
    db.detectionRun.findMany({
      where: {
        status: "completed",
        started_at: { gte: monthStart, lt: monthEnd },
        completed_at: { not: null },
      },
      select: { high_count: true },
    }),
    db.detectionRun.count({
      where: { status: "failed", started_at: { gte: monthStart, lt: monthEnd } },
    }),
    db.$queryRaw<{ d: string; n: bigint }[]>`
      SELECT to_char(started_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD') AS d,
             COUNT(*)::bigint AS n
        FROM "DetectionRun"
       WHERE started_at >= ${monthStart} AND started_at < ${monthEnd}
       GROUP BY 1
       ORDER BY 1 ASC
    `,
    db.lLMConfig.findFirst({
      where: { is_active: true },
      select: { name: true, provider: true, api_protocol: true, model: true },
    }),
    db.lLMCallTrace.findFirst({
      orderBy: { called_at: "desc" },
      select: { called_at: true, error: true },
    }),
  ]);

  const failRate = runsMonth > 0 ? (failedRuns / runsMonth) * 100 : 0;
  const passedCount = completedRuns.filter((r) => (r.high_count ?? 1) === 0).length;
  const passRate = completedRuns.length > 0 ? (passedCount / completedRuns.length) * 100 : null;

  // 当月每日 run 数 (1 号 → 月末)
  const dayMap = new Map(runsByDay.map((r) => [r.d, Number(r.n)]));
  const days: DailyCount[] = [];
  for (let dayIdx = 1; dayIdx <= daysInMonth; dayIdx++) {
    const key = `${year}-${String(month).padStart(2, "0")}-${String(dayIdx).padStart(2, "0")}`;
    const label = `${String(month).padStart(2, "0")}-${String(dayIdx).padStart(2, "0")}`;
    days.push({ day: label, count: dayMap.get(key) ?? 0 });
  }

  // AI 配置状态
  let aiStatus: { kind: "ok" | "warn" | "bad"; line: string };
  if (!activeLLM) {
    aiStatus = { kind: "bad", line: "未启用任何配置 — 检测流程无法运行" };
  } else {
    const protoLabel = activeLLM.api_protocol === "anthropic" ? "Anthropic API" : "OpenAI 兼容";
    const recentFail = lastLLMCall && lastLLMCall.error
      ? `· 最近一次调用失败 (${lastLLMCall.called_at.toLocaleString("zh-CN", { hour12: false }).slice(5, 16)})`
      : "";
    aiStatus = {
      kind: recentFail ? "warn" : "ok",
      line: `${activeLLM.name} · ${protoLabel} · ${activeLLM.model}${recentFail ? " " + recentFail : ""}`,
    };
  }

  return {
    runsMonth,
    runsMonthDelta: runsPrevMonth > 0 ? Math.round(((runsMonth - runsPrevMonth) / runsPrevMonth) * 100) : null,
    activeUsers,
    totalUsers,
    llmCallsMonth,
    passRate,
    failRate,
    days,
    aiStatus,
    monthLabel,
    monthStart,
    monthEnd,
    daysInMonth,
    preset,
    regionFilter,
  };
}

export default async function AdminHome({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  // /admin = 通用概览首页, 所有有 admin 任意 module 权限的用户都能看.
  // (之前在这里做"按 role 跳到子页面"的分发器, 但导致 sidebar 点"概览首页"
  // 永远跳走, UX 反直觉. 改成不分发, 各 role 通过 sidebar 自己进子页面.)
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  // 兜底：有任意 module:* 权限即可访问概览；全无权限（如纯 presales）跳回首页
  const MODULE_KEYS = [
    "module:overview", "module:standards", "module:cases", "module:runlogs",
    "module:samples", "module:roster", "module:users", "module:llm",
    "module:snapshots", "module:usage", "module:maintenance", "module:settings",
  ] as const;
  const hasAnyModule = MODULE_KEYS.some((k) => hasPermission(session, k));
  if (!hasAnyModule) redirect("/");

  const data = await fetchOverview(searchParams);
  const max = Math.max(...data.days.map((d) => d.count), 1);
  // 月初进入时趋势数据少,sparkline 取本月已有的天数 (最多 13 天)
  const sparkSlice = data.days.slice(-Math.min(13, data.daysInMonth)).map((d) => d.count);
  const sparkMax = Math.max(...sparkSlice, 1);

  const regionParam = Array.isArray(searchParams.region)
    ? searchParams.region[0]
    : searchParams.region ?? "";

  return (
    <div className="page" style={{ padding: "28px 36px 80px", maxWidth: 1320 }}>
      {/* — eyebrow ——————————————————————————————————————————— */}
      <div className="at-eyebrow" style={{ marginBottom: 10 }}>
        <span className="at-eyebrow-rule" />
        <span>STUDIO · 工作室总览</span>
        <span style={{ color: "var(--ink-4)" }}>·</span>
        <span style={{ fontFamily: "var(--font-mono)", color: "var(--ink-3)", fontSize: 11 }}>
          {data.monthLabel} · MTD
        </span>
        {regionParam && (
          <>
            <span style={{ color: "var(--ink-4)" }}>·</span>
            <span style={{ color: "var(--ink-3)", fontSize: 11, fontFamily: "var(--font-mono)" }}>{regionParam}</span>
          </>
        )}
      </div>

      {/* — hero h1 ———————————————————————————————————————————— */}
      <h1 className="at-h1" style={{ marginBottom: 6 }}>
        这一<em>时段</em>,共完成了{" "}
        <em>{data.runsMonth.toLocaleString()}</em> 次检测。
      </h1>

      {/* — filter bar ————————————————————————————————————————— */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 26, flexWrap: "wrap" }}>
        <Suspense fallback={null}>
          <OverviewFilters />
        </Suspense>
      </div>

      {/* — KPI cards (4 col, at-card + sparklines) ——————————— */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 22 }}>
        <KpiCard
          label="检测次数"
          num={data.runsMonth.toLocaleString()}
          unit="次"
          delta={
            data.runsMonthDelta == null
              ? "→ 本月合计"
              : `${data.runsMonthDelta > 0 ? "↗ +" : data.runsMonthDelta < 0 ? "↘ " : "→ "}${data.runsMonthDelta}% · 较上月`
          }
          up={data.runsMonthDelta == null ? null : data.runsMonthDelta > 0 ? true : data.runsMonthDelta < 0 ? false : null}
          spark={sparkSlice}
          sparkMax={sparkMax}
          color="var(--terra)"
        />
        <KpiCard
          label="启用账号"
          num={String(data.activeUsers)}
          unit={`/ ${data.totalUsers}`}
          delta="→ 已启用账号数"
          up={null}
          spark={[data.activeUsers, data.activeUsers]}
          sparkMax={Math.max(data.totalUsers, 1)}
          color="var(--sage)"
        />
        <KpiCard
          label="AI 调用"
          num={data.llmCallsMonth.toLocaleString()}
          unit="次"
          delta="→ 本月合计"
          up={null}
          spark={sparkSlice}
          sparkMax={sparkMax}
          color="var(--ink)"
        />
        <KpiCard
          label="文档通过率"
          num={data.passRate !== null ? `${data.passRate.toFixed(1)}` : "—"}
          unit="%"
          delta="→ 无需修正问题的文档占比"
          up={data.passRate !== null ? data.passRate >= 50 : null}
          spark={sparkSlice}
          sparkMax={sparkMax}
          color="var(--terra)"
        />
      </section>

      {/* — throughput area chart ——————————————————————————————— */}
      <section className="at-card" style={{ padding: "22px 26px 16px", marginBottom: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
          <div>
            <div className="at-card-eyebrow">THROUGHPUT · 每日检测量</div>
            <div className="at-h2" style={{ fontSize: 26, marginTop: 4 }}>
              <em>本月趋势</em>
            </div>
          </div>
          <div style={{ display: "flex", gap: 14, alignItems: "center", fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>
            <span>
              <i style={{ display: "inline-block", width: 8, height: 8, background: "var(--terra)", borderRadius: 99, marginRight: 6, verticalAlign: "middle" }} />
              本月
            </span>
            <span>
              <i style={{ display: "inline-block", width: 24, height: 1, background: "var(--ink-4)", marginRight: 6, verticalAlign: "middle" }} />
              上月
            </span>
          </div>
        </div>
        <ThroughputChartClient days={data.days} max={max} />
        <div style={{
          borderTop: "1px solid var(--line)",
          marginTop: 14, paddingTop: 12,
          display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14,
        }}>
          <MiniMetric label="一次通过率" value={data.passRate !== null ? data.passRate.toFixed(1) : "—"} unit="%" />
          <MiniMetric label="AI 调用次数" value={data.llmCallsMonth.toLocaleString()} unit="次" />
          <MiniMetric label="失败率" value={data.failRate.toFixed(1)} unit="%" />
        </div>
      </section>

      {/* — deckle divider ————————————————————————————————————— */}
      <div className="at-deckle"><span className="at-deckle-ico">✦</span></div>

      {/* — system status + shortcuts ————————————————————————— */}
      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 0 }}>
        {/* Status cards */}
        <div>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
            <h2 className="at-h2" style={{ fontSize: 22 }}><em>系统状态</em></h2>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
            <StatusCard ok title="API 服务" line="服务端实时聚合 · 正常" />
            <StatusCard ok title="数据库" line="Postgres · 在线" />
            <StatusCard
              ok={data.aiStatus.kind === "ok"}
              warn={data.aiStatus.kind === "warn"}
              bad={data.aiStatus.kind === "bad"}
              title="AI 配置"
              line={data.aiStatus.line}
              href="/admin/llm"
            />
          </div>
        </div>

        {/* Shortcuts */}
        <div>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
            <h2 className="at-h2" style={{ fontSize: 22 }}><em>快捷操作</em></h2>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {([
              { ico: "+", t: "新增团队成员", s: "从花名册导入", href: "/admin/roster" },
              { ico: "↓", t: "前往运行日志", s: "查看近期检测记录", href: "/admin/runlogs" },
              { ico: "⚙", t: "LLM Provider 配置", s: "管理 AI 调用配置", href: "/admin/llm" },
            ] as const).map((q) => (
              <Link key={q.t} href={q.href} style={{
                display: "flex", alignItems: "center", gap: 14,
                padding: "12px 14px",
                background: "oklch(1 0 0 / 0.6)",
                border: "1px solid var(--line)",
                borderRadius: 14,
                textDecoration: "none", color: "var(--ink)",
                transition: "all 200ms",
              }}>
                <span style={{
                  width: 32, height: 32, borderRadius: 10,
                  display: "grid", placeItems: "center",
                  background: "var(--terra-soft)",
                  color: "var(--terra)",
                  fontFamily: "var(--font-display)", fontSize: 18, fontStyle: "italic",
                  flexShrink: 0,
                }}>{q.ico}</span>
                <div>
                  <div style={{ fontWeight: 500, fontSize: 13.5 }}>{q.t}</div>
                  <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 2 }}>{q.s}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---- 子组件 ---- */

function sparkPath(pts: number[], w = 100, h = 28): string {
  const mn = Math.min(...pts), mx = Math.max(...pts), rng = mx - mn || 1;
  return pts
    .map((p, i) => `${i ? "L" : "M"} ${(i / Math.max(pts.length - 1, 1)) * w} ${h - ((p - mn) / rng) * h}`)
    .join(" ");
}

function KpiCard({
  label,
  num,
  unit,
  delta,
  up,
  spark,
  sparkMax,
  color,
}: {
  label: string;
  num: string;
  unit?: string;
  delta: string;
  up: boolean | null;
  spark: number[];
  sparkMax: number;
  color?: string;
}) {
  const deltaColor = up === true ? "var(--sage)" : up === false ? "var(--terra)" : "var(--ink-3)";
  const sparkColor = deltaColor;
  void sparkMax; // sparkMax used implicitly in parent normalization
  return (
    <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="at-card-eyebrow">{label}</div>
      <div style={{
        fontFamily: "var(--font-display)", fontSize: 52, lineHeight: 1,
        letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums",
        color: color ?? "var(--ink)",
      }}>
        {num}
        {unit && (
          <span style={{ fontSize: 17, color: "var(--ink-3)", marginLeft: 4, fontStyle: "italic" }}>
            {unit}
          </span>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", marginTop: 4 }}>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: deltaColor }}>
          {delta}
        </span>
        <svg viewBox="0 0 100 28" width="100" height="28">
          <path
            d={sparkPath(spark)}
            fill="none"
            stroke={sparkColor}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

interface ThroughputChartProps {
  days: Array<{ day: string; count: number }>;
  max: number;
}

function ThroughputChart({ days, max }: ThroughputChartProps) {
  const W = 720, H = 180;
  const PAD_B = 20;
  const chartH = H - PAD_B;
  const n = days.length;

  const pts = days.map((d, i) => ({
    x: n <= 1 ? W / 2 : (i / (n - 1)) * W,
    y: chartH - (d.count / Math.max(max, 1)) * (chartH - 10),
    count: d.count,
  }));

  const linePath = pts.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${W} ${chartH} L 0 ${chartH} Z`;

  // find peak
  const peakIdx = pts.reduce((best, p, i) => (p.count > (pts[best]?.count ?? 0) ? i : best), 0);
  const peak = pts[peakIdx];

  // x-axis ticks
  const lastIdx = n - 1;
  const tickIdxSet = new Set([0, Math.min(7, lastIdx), Math.min(14, lastIdx), Math.min(21, lastIdx), lastIdx]);
  const ticks = [...tickIdxSet].filter((i) => i < n);

  // grid lines (5)
  const gridLines = [0, 1, 2, 3, 4].map((i) => 10 + (i / 4) * (chartH - 10));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      <defs>
        <linearGradient id="at-area-admin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="oklch(0.55 0.16 35 / 0.28)" />
          <stop offset="100%" stopColor="oklch(0.55 0.16 35 / 0)" />
        </linearGradient>
      </defs>
      {/* grid */}
      {gridLines.map((y, i) => (
        <line key={i} x1="0" x2={W} y1={y} y2={y}
          stroke="oklch(0.86 0.02 75)" strokeWidth="1"
          strokeDasharray={i === gridLines.length - 1 ? "0" : "2 4"} />
      ))}
      {/* area fill */}
      {n > 1 && <path d={areaPath} fill="url(#at-area-admin)" />}
      {/* line */}
      {n > 1 && (
        <path d={linePath} fill="none" stroke="var(--terra)"
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {/* peak dot */}
      {peak && peak.count > 0 && (
        <>
          <circle cx={peak.x} cy={peak.y} r="6" fill="var(--terra)" />
          <circle cx={peak.x} cy={peak.y} r="11" fill="oklch(0.55 0.16 35 / 0.18)" />
          <text x={peak.x} y={peak.y - 14} textAnchor="middle"
            fontSize="11" fontFamily='"JetBrains Mono", monospace'
            fill="var(--ink)">
            peak · {peak.count}
          </text>
        </>
      )}
      {/* x-axis labels */}
      {ticks.map((i) => (
        <text key={i} x={pts[i]?.x ?? 0} y={H - 2}
          fontSize="11" fontFamily='"JetBrains Mono", monospace'
          fill="var(--ink-3)" textAnchor="middle">
          {days[i]?.day ?? ""}
        </text>
      ))}
    </svg>
  );
}

function MiniMetric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <div style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-4)", textTransform: "uppercase", letterSpacing: "0.12em" }}>{label}</div>
      <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontVariantNumeric: "tabular-nums", lineHeight: 1.2, marginTop: 4, color: "var(--ink)" }}>
        {value}
        <span style={{ fontSize: 13, color: "var(--ink-3)", marginLeft: 3, fontStyle: "italic" }}>{unit}</span>
      </div>
    </div>
  );
}

function StatusCard({ ok, warn, bad, title, line, href }: { ok?: boolean; warn?: boolean; bad?: boolean; title: string; line: string; href?: string }) {
  const color = ok ? "var(--ok)" : warn ? "var(--warn)" : bad ? "var(--high)" : "var(--ink-3)";
  const inner = (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: color, flexShrink: 0 }} />
        <b style={{ fontSize: 13, fontFamily: "var(--font-display)" }}>{title}</b>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>{line}</div>
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="at-card"
        style={{
          padding: "14px 16px",
          textDecoration: "none",
          color: "inherit",
          display: "block",
          cursor: "pointer",
        }}
      >
        {inner}
      </Link>
    );
  }
  return (
    <div className="at-card" style={{ padding: "14px 16px" }}>
      {inner}
    </div>
  );
}
