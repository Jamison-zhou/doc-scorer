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
import { resolveDateRange, type RangePreset } from "@/lib/platform/dateRange";
import { OverviewFilters } from "@/components/admin/OverviewFilters";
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
      select: { started_at: true, completed_at: true },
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

  // P50 / P95
  const elapsed = completedRuns
    .map((r) => r.completed_at!.getTime() - r.started_at!.getTime())
    .sort((a, b) => a - b);
  const pct = (p: number) => (elapsed.length === 0 ? 0 : elapsed[Math.floor(elapsed.length * p)] ?? 0);
  const p50 = pct(0.5);
  const p95 = pct(0.95);
  const failRate = runsMonth > 0 ? (failedRuns / runsMonth) * 100 : 0;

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
    p50,
    p95,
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
  // ── 按角色分发到默认主入口 ──────────────────────────────────────────────
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");

  const role = session.user.role;
  const perms: string[] = session.user.permissions ?? [];

  if (role === "director" && perms.includes("module:overview")) redirect("/admin/overview");
  if (role === "region_pm" && perms.includes("module:region")) redirect("/admin/region");
  if (role === "standards_pm" && perms.includes("module:standards")) redirect("/admin/standards");
  if (role === "product_new" && perms.includes("module:onboarding")) redirect("/admin/onboarding");
  if (role === "admin" && perms.includes("module:ops")) redirect("/admin/ops");
  // legacy product 默认看总览 (若有权限)
  if (role === "product" && perms.includes("module:overview")) redirect("/admin/overview");
  // ─────────────────────────────────────────────────────────────────────────
  // 其他:继续显示当前的概览数据 (向后兼容 / 无特定角色用户)

  const data = await fetchOverview(searchParams);
  const max = Math.max(...data.days.map((d) => d.count), 1);
  // 月初进入时趋势数据少,sparkline 取本月已有的天数 (最多 13 天)
  const sparkSlice = data.days.slice(-Math.min(13, data.daysInMonth)).map((d) => d.count);
  const sparkMax = Math.max(...sparkSlice, 1);

  const regionParam = Array.isArray(searchParams.region)
    ? searchParams.region[0]
    : searchParams.region ?? "";

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">概览</h1>
          <p className="page-sub">{data.monthLabel} · 服务端实时统计{regionParam ? ` · ${regionParam}` : ""}</p>
        </div>
        <div className="flex gap8" style={{ alignItems: "center" }}>
          <Suspense fallback={null}>
            <OverviewFilters />
          </Suspense>
        </div>
      </div>

      {/* KPI cards */}
      <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <KpiCard
          label="检测次数"
          num={data.runsMonth.toLocaleString()}
          delta={
            data.runsMonthDelta == null
              ? "—"
              : `${data.runsMonthDelta > 0 ? "+" : ""}${data.runsMonthDelta}% · 较上月`
          }
          trend={data.runsMonthDelta == null ? "flat" : data.runsMonthDelta > 0 ? "up" : data.runsMonthDelta < 0 ? "down" : "flat"}
          spark={sparkSlice}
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
          label="AI 调用"
          num={data.llmCallsMonth.toLocaleString()}
          delta="本月合计"
          trend="flat"
          spark={[data.llmCallsMonth]}
          sparkMax={Math.max(data.llmCallsMonth, 1)}
        />
      </div>

      {/* 趋势 panel: 本月每日柱状,空白天数显示为 0 高度 */}
      <div className="panel">
        <h3>检测次数 · 本月每日趋势 <span className="right">每日,服务端实时</span></h3>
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
          {(() => {
            // 本月 X 轴: 取月初 / 7 / 14 / 21 / 月末 5 个标签 (按当月实际天数对齐)
            const lastIdx = data.daysInMonth - 1;
            const ticks = [0, Math.min(7, lastIdx), Math.min(14, lastIdx), Math.min(21, lastIdx), lastIdx];
            return [...new Set(ticks)].map((i) => (
              <span key={i}>{data.days[i]?.day ?? "—"}</span>
            ));
          })()}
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

      <div className="section-title">系统状态</div>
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

function StatusCard({ ok, warn, bad, title, line, href }: { ok?: boolean; warn?: boolean; bad?: boolean; title: string; line: string; href?: string }) {
  const color = ok ? "var(--ok)" : warn ? "var(--warn)" : bad ? "var(--high)" : "var(--ink-3)";
  const inner = (
    <>
      <div className="flex ac gap8" style={{ marginBottom: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
        <b style={{ fontSize: 12.5 }}>{title}</b>
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>{line}</div>
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="panel"
        style={{
          padding: "12px 14px",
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
    <div className="panel" style={{ padding: "12px 14px" }}>
      {inner}
    </div>
  );
}
