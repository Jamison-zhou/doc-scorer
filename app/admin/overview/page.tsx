/**
 * /admin/overview — 业务总览 (Phase 3, R1 director 主用)
 *
 * requirePermission: module:overview
 *
 * 布局:
 *   [RegionFilter] [TimeRangePicker]
 *   ┌──────┬──────┬──────┬──────┐
 *   │检测数│活用户│采纳率│覆盖率│
 *   └──────┴──────┴──────┴──────┘
 *   ┌─────────────────────────────────┐
 *   │ 团队最常错 TOP 5 (bar)          │
 *   └─────────────────────────────────┘
 *   ┌─────────────────────────────────┐
 *   │ 本期 vs 上期 进步曲线            │
 *   └─────────────────────────────────┘
 *
 * 注: RegionFilter / TimeRangePicker 依赖 Agent N 完成后接上真组件。
 * 当前用 stub 让 tsc 通过。
 */

import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

// 依赖 Agent N — 真实组件完成后删掉 stub,改成正式 import:
// import { RegionFilter }     from "@/components/admin/RegionFilter";
// import { TimeRangePicker }  from "@/components/admin/TimeRangePicker";
import {
  RegionFilter,
  TimeRangePicker,
} from "./_stubs"; // stub: tsc 占位

export const dynamic = "force-dynamic";

// ────────────────────────────────────────────────────────────────────
// 时间范围工具
// ────────────────────────────────────────────────────────────────────

type TimeRange = "week" | "month" | "quarter";

function getDateRange(range: TimeRange): { from: Date; prev_from: Date; prev_to: Date } {
  const now = new Date();
  const ms: Record<TimeRange, number> = {
    week: 7 * 86_400_000,
    month: 30 * 86_400_000,
    quarter: 90 * 86_400_000,
  };
  const span = ms[range] ?? ms.month;
  const from = new Date(now.getTime() - span);
  const prev_to = from;
  const prev_from = new Date(from.getTime() - span);
  return { from, prev_from, prev_to };
}

// ────────────────────────────────────────────────────────────────────
// 数据加载
// ────────────────────────────────────────────────────────────────────

interface OverviewStats {
  totalRuns: number;
  activeUsers: number;
  avgAdoptionRate: number | null;   // null → "—"
  standardCoverage: number | null;  // null → "—"
  top5findings: Array<{ category: string; count: number }>;
  issueAvgCurrent: number | null;
  issueAvgPrev: number | null;
}

async function loadOverviewStats(
  region: string | null,
  range: TimeRange,
): Promise<OverviewStats> {
  const { from, prev_from, prev_to } = getDateRange(range);

  // 基础 where 条件
  const baseWhere = {
    completed_at: { gte: from },
    status: "completed" as const,
    ...(region ? { user: { region } } : {}),
  };

  // ── KPI 1 & 2 ──────────────────────────────────────────────────────
  const [totalRuns, activeUserRows] = await Promise.all([
    db.detectionRun.count({ where: baseWhere }),
    db.detectionRun.groupBy({
      by: ["user_id"],
      where: baseWhere,
      _count: { _all: true },
    }),
  ]);

  const activeUsers = activeUserRows.length;

  // ── KPI 3 & 4 + holistic_report in-memory ──────────────────────────
  // 数据量小,直接 findMany 然后 in-memory 处理
  const runs = await db.detectionRun.findMany({
    where: baseWhere,
    select: {
      total_issues: true,
      detection_report: true,
      holistic_report: true,
    },
  });

  // 采纳率:detection_report.meta.adoption_rate (graceful,可能不存在)
  const adoptionRates: number[] = [];
  for (const r of runs) {
    try {
      const meta = (r.detection_report as Record<string, unknown> | null)?.meta;
      if (meta && typeof meta === "object") {
        const ar = (meta as Record<string, unknown>).adoption_rate;
        if (typeof ar === "number" && !isNaN(ar)) adoptionRates.push(ar);
      }
    } catch {
      // graceful ignore
    }
  }
  const avgAdoptionRate =
    adoptionRates.length > 0
      ? adoptionRates.reduce((a, b) => a + b, 0) / adoptionRates.length
      : null;

  // 标准模块覆盖率: detection_report.meta.used_standard_module === true
  let usedStdCount = 0;
  let stdTotal = 0;
  for (const r of runs) {
    try {
      const meta = (r.detection_report as Record<string, unknown> | null)?.meta;
      if (meta && typeof meta === "object") {
        stdTotal++;
        const used = (meta as Record<string, unknown>).used_standard_module;
        if (used === true) usedStdCount++;
      }
    } catch {
      // graceful ignore
    }
  }
  const standardCoverage = stdTotal > 0 ? usedStdCount / stdTotal : null;

  // ── TOP 5 findings ─────────────────────────────────────────────────
  const categoryCounts = new Map<string, number>();
  for (const r of runs) {
    try {
      const hr = r.holistic_report as Record<string, unknown> | null;
      if (!hr) continue;
      const findings = hr.findings;
      if (!Array.isArray(findings)) continue;
      for (const f of findings) {
        if (f && typeof f === "object") {
          const cat = (f as Record<string, unknown>).category;
          if (typeof cat === "string" && cat) {
            categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
          }
        }
      }
    } catch {
      // graceful ignore
    }
  }
  const top5findings = Array.from(categoryCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, count]) => ({ category, count }));

  // ── 进步曲线:本期 vs 上期 issue_count 平均 ──────────────────────────
  const prevRuns = await db.detectionRun.findMany({
    where: {
      completed_at: { gte: prev_from, lt: prev_to },
      status: "completed",
      ...(region ? { user: { region } } : {}),
    },
    select: { total_issues: true },
  });

  const avg = (arr: Array<{ total_issues: number | null }>) => {
    const vals = arr.map((r) => r.total_issues ?? 0);
    return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };

  const issueAvgCurrent = avg(runs);
  const issueAvgPrev = avg(prevRuns);

  return {
    totalRuns,
    activeUsers,
    avgAdoptionRate,
    standardCoverage,
    top5findings,
    issueAvgCurrent,
    issueAvgPrev,
  };
}

// ────────────────────────────────────────────────────────────────────
// 子组件: KPI 卡
// ────────────────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  sub,
  delta,
  deltaDir,
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: string;
  deltaDir?: "up" | "down" | "flat";
}) {
  return (
    <div className="kpi">
      <div className="lbl">{label}</div>
      <div className="num tnum">
        {value}
        {sub && <small>{sub}</small>}
      </div>
      {delta && (
        <div className={`delta ${deltaDir ?? "flat"}`}>
          <span>{delta}</span>
        </div>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// 子组件: 进步曲线对比
// ────────────────────────────────────────────────────────────────────

function ProgressCurve({
  current,
  prev,
}: {
  current: number | null;
  prev: number | null;
}) {
  if (current === null || prev === null || prev === 0) {
    return (
      <div style={{ padding: "20px 0", color: "var(--ink-3)", fontSize: 13 }}>
        数据不足，暂无对比
      </div>
    );
  }

  // 问题数下降 = 进步 (good)
  const diff = current - prev;
  const pct = ((diff / prev) * 100).toFixed(1);
  const isImproved = diff < 0;
  const isFlat = diff === 0;

  return (
    <div style={{ display: "flex", gap: 32, alignItems: "flex-start" }}>
      {/* 本期 */}
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 11, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
          本期平均问题数
        </div>
        <div className="tnum" style={{ fontSize: 32, fontWeight: 600, fontFamily: "var(--font-mono)" }}>
          {current.toFixed(1)}
        </div>
      </div>

      {/* 箭头 + 百分比 */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 20 }}>
        <div
          style={{
            fontSize: 24,
            color: isFlat ? "var(--ink-3)" : isImproved ? "var(--ok)" : "var(--high)",
          }}
        >
          {isFlat ? "→" : isImproved ? "↓" : "↑"}
        </div>
        <div
          className="tnum"
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: isFlat ? "var(--ink-3)" : isImproved ? "var(--ok)" : "var(--high)",
          }}
        >
          {isImproved ? "" : "+"}{pct}%
        </div>
        <div style={{ fontSize: 10.5, color: "var(--ink-4)", marginTop: 2 }}>vs 上期</div>
      </div>

      {/* 上期 */}
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 11, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
          上期平均问题数
        </div>
        <div className="tnum" style={{ fontSize: 32, fontWeight: 600, fontFamily: "var(--font-mono)", color: "var(--ink-3)" }}>
          {prev.toFixed(1)}
        </div>
      </div>

      {/* 说明 */}
      <div style={{ marginLeft: "auto", maxWidth: 200, fontSize: 12, color: "var(--ink-3)", paddingTop: 12, lineHeight: 1.6 }}>
        {isImproved
          ? `本期每检测平均问题数比上期减少 ${Math.abs(Number(pct))}%，团队整体在进步。`
          : isFlat
          ? "与上期持平。"
          : `本期每检测平均问题数比上期增加 ${Math.abs(Number(pct))}%，需关注。`}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// Page
// ────────────────────────────────────────────────────────────────────

interface SearchParams {
  region?: string;
  range?: string;
}

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const auth = await requirePermission("module:overview");
  if (!auth.ok) {
    // requirePermission returns NextResponse on failure; in a Server Component
    // we must redirect instead of returning a NextResponse directly
    redirect("/");
  }

  const region = (searchParams.region && searchParams.region !== "all")
    ? searchParams.region
    : null;
  const range: TimeRange =
    (searchParams.range as TimeRange | undefined) === "week"
      ? "week"
      : (searchParams.range as TimeRange | undefined) === "quarter"
      ? "quarter"
      : "month";

  const stats = await loadOverviewStats(region, range);

  // 格式化辅助
  const fmtPct = (n: number | null) =>
    n !== null ? `${(n * 100).toFixed(1)}%` : "—";
  const fmtNum = (n: number) => n.toLocaleString("zh-CN");

  // 进步方向 delta
  let deltaDir: "up" | "down" | "flat" | undefined;
  let deltaLabel: string | undefined;
  if (
    stats.issueAvgCurrent !== null &&
    stats.issueAvgPrev !== null &&
    stats.issueAvgPrev !== 0
  ) {
    const diff = stats.issueAvgCurrent - stats.issueAvgPrev;
    const pct = ((diff / stats.issueAvgPrev) * 100).toFixed(1);
    if (Math.abs(diff) < 0.01) {
      deltaDir = "flat";
      deltaLabel = "与上期持平";
    } else if (diff < 0) {
      deltaDir = "up"; // 问题数减少 = 进步 = 用 "up" 表示 good
      deltaLabel = `vs 上期 ${pct}%`;
    } else {
      deltaDir = "down"; // 问题数增加 = 退步
      deltaLabel = `vs 上期 +${pct}%`;
    }
  }

  // bar chart 最大值
  const maxCount = stats.top5findings[0]?.count ?? 1;

  return (
    <div className="page">
      {/* 页头 */}
      <div className="page-head">
        <div>
          <h1 className="page-title">业务总览</h1>
          <p className="page-sub">跨大区检测质量与团队效能分析</p>
        </div>
      </div>

      {/* 过滤器区 — 依赖 Agent N 组件 */}
      <div
        style={{
          display: "flex",
          gap: 12,
          alignItems: "center",
          marginBottom: 20,
          flexWrap: "wrap",
        }}
      >
        {/* 依赖 Agent N: RegionFilter */}
        <RegionFilter current={region ?? "all"} />
        {/* 依赖 Agent N: TimeRangePicker */}
        <TimeRangePicker current={range} />
      </div>

      {/* KPI 卡片 */}
      <div className="kpi-grid">
        <KpiCard
          label="总检测数"
          value={fmtNum(stats.totalRuns)}
          sub="次"
          delta={deltaLabel}
          deltaDir={deltaDir}
        />
        <KpiCard
          label="活跃用户数"
          value={fmtNum(stats.activeUsers)}
          sub="人"
        />
        <KpiCard
          label="平均采纳率"
          value={fmtPct(stats.avgAdoptionRate)}
        />
        <KpiCard
          label="标准模块覆盖率"
          value={fmtPct(stats.standardCoverage)}
        />
      </div>

      {/* 团队最常错 TOP 5 */}
      <div className="section-title" style={{ marginTop: 8 }}>
        团队最常错 TOP 5
      </div>
      <div className="panel" style={{ marginBottom: 20 }}>
        {stats.top5findings.length === 0 ? (
          <div
            style={{
              padding: "24px 0",
              textAlign: "center",
              color: "var(--ink-3)",
              fontSize: 13,
            }}
          >
            当前筛选条件下暂无数据
          </div>
        ) : (
          stats.top5findings.map((item, i) => {
            const fillPct = Math.round((item.count / maxCount) * 100);
            return (
              <div className="hit-bar-row" key={item.category}>
                <div className="id">{i + 1}</div>
                <div className="lbl">
                  <span
                    style={{
                      minWidth: 120,
                      maxWidth: 200,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.category}
                  </span>
                  <div className="bar">
                    <div
                      className="fill"
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                </div>
                <div className="n">{fmtNum(item.count)} 次</div>
              </div>
            );
          })
        )}
      </div>

      {/* 进步曲线: 本期 vs 上期 */}
      <div className="section-title">本期 vs 上期 进步曲线</div>
      <div className="panel" style={{ marginBottom: 20 }}>
        <ProgressCurve
          current={stats.issueAvgCurrent}
          prev={stats.issueAvgPrev}
        />
      </div>
    </div>
  );
}
