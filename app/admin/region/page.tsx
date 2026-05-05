/**
 * /admin/region — 大区运营 (Phase 3, R2 region_pm 主用)
 *
 * requirePermission: module:region
 *
 * 功能:
 *   - 顶部过滤器: RegionFilter(lockedTo=session.user.region) + TimeRangePicker
 *   - 当前大区 KPI: 检测数 / 平均问题数 / 平均采纳率 / 同比上期变化
 *   - 大区下售前个人排名 Top 10 表格
 *   - 大区横向对比 bar (各大区对比,当前大区高亮)
 *
 * 注: RegionFilter / TimeRangePicker 依赖 Agent N 完成后接上真组件。
 * 当前用 stub 让 tsc 通过。
 */

import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import type { Session } from "next-auth";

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
// 数据结构
// ────────────────────────────────────────────────────────────────────

interface RegionKpi {
  totalRuns: number;
  avgIssues: number | null;
  avgAdoptionRate: number | null;
  prevAvgIssues: number | null;
}

interface PersonRank {
  userId: string;
  name: string;
  email: string | null;
  runCount: number;
  avgIssues: number | null;
  avgAdoptionRate: number | null;
}

interface RegionBar {
  region: string;
  totalRuns: number;
  avgIssues: number | null;
  avgAdoptionRate: number | null;
}

// ────────────────────────────────────────────────────────────────────
// 数据加载
// ────────────────────────────────────────────────────────────────────

async function loadRegionStats(
  region: string,
  range: TimeRange,
): Promise<{
  kpi: RegionKpi;
  ranking: PersonRank[];
  allRegions: RegionBar[];
}> {
  const { from, prev_from, prev_to } = getDateRange(range);

  // ── 当前大区 KPI ───────────────────────────────────────────────────
  const currentRuns = await db.detectionRun.findMany({
    where: {
      completed_at: { gte: from },
      status: "completed",
      user: { region },
    },
    select: {
      user_id: true,
      total_issues: true,
      detection_report: true,
    },
  });

  const prevRuns = await db.detectionRun.findMany({
    where: {
      completed_at: { gte: prev_from, lt: prev_to },
      status: "completed",
      user: { region },
    },
    select: { total_issues: true },
  });

  const extractAdoptionRate = (run: { detection_report: unknown }): number | null => {
    try {
      const meta = (run.detection_report as Record<string, unknown> | null)?.meta;
      if (meta && typeof meta === "object") {
        const ar = (meta as Record<string, unknown>).adoption_rate;
        if (typeof ar === "number" && !isNaN(ar)) return ar;
      }
    } catch {
      // graceful
    }
    return null;
  };

  const safeAvg = (nums: number[]) =>
    nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : null;

  const issues = currentRuns.map((r) => r.total_issues ?? 0);
  const prevIssues = prevRuns.map((r) => r.total_issues ?? 0);
  const adoptionRates = currentRuns
    .map(extractAdoptionRate)
    .filter((v): v is number => v !== null);

  const kpi: RegionKpi = {
    totalRuns: currentRuns.length,
    avgIssues: safeAvg(issues),
    avgAdoptionRate: safeAvg(adoptionRates),
    prevAvgIssues: safeAvg(prevIssues),
  };

  // ── 大区下个人排名 ─────────────────────────────────────────────────
  // EmployeeRoster.department LIKE '<region>%' → 关联 user_id → DetectionRun
  const rosterRows = await db.employeeRoster.findMany({
    where: {
      department: { startsWith: region },
      is_active: true,
      user_id: { not: null },
    },
    select: { user_id: true },
  });
  const rosterUserIds = rosterRows
    .map((r) => r.user_id)
    .filter((id): id is string => id !== null);

  let ranking: PersonRank[] = [];
  if (rosterUserIds.length > 0) {
    // 按 user_id group
    const userRunsMap = new Map<
      string,
      { issues: number[]; adoptionRates: number[] }
    >();
    for (const id of rosterUserIds) {
      userRunsMap.set(id, { issues: [], adoptionRates: [] });
    }

    const rankRuns = await db.detectionRun.findMany({
      where: {
        completed_at: { gte: from },
        status: "completed",
        user_id: { in: rosterUserIds },
      },
      select: {
        user_id: true,
        total_issues: true,
        detection_report: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });

    for (const r of rankRuns) {
      const slot = userRunsMap.get(r.user_id);
      if (!slot) continue;
      slot.issues.push(r.total_issues ?? 0);
      const ar = extractAdoptionRate(r);
      if (ar !== null) slot.adoptionRates.push(ar);
    }

    // 取有检测数据的用户,按检测数降序 Top 10
    const userMeta = new Map<string, { name: string; email: string | null }>();
    for (const r of rankRuns) {
      if (!userMeta.has(r.user_id)) {
        userMeta.set(r.user_id, {
          name: r.user?.name ?? r.user_id,
          email: r.user?.email ?? null,
        });
      }
    }

    ranking = Array.from(userRunsMap.entries())
      .filter(([, v]) => v.issues.length > 0)
      .sort((a, b) => b[1].issues.length - a[1].issues.length)
      .slice(0, 10)
      .map(([userId, v]) => {
        const meta = userMeta.get(userId);
        return {
          userId,
          name: meta?.name ?? userId,
          email: meta?.email ?? null,
          runCount: v.issues.length,
          avgIssues: safeAvg(v.issues),
          avgAdoptionRate: safeAvg(v.adoptionRates),
        };
      });
  }

  // ── 各大区横向对比 ─────────────────────────────────────────────────
  // 取所有 completed run 的 user.region 聚合
  const allCompletedRuns = await db.detectionRun.findMany({
    where: {
      completed_at: { gte: from },
      status: "completed",
    },
    select: {
      total_issues: true,
      detection_report: true,
      user: { select: { region: true } },
    },
  });

  const regionMap = new Map<
    string,
    { issues: number[]; adoptionRates: number[] }
  >();
  for (const r of allCompletedRuns) {
    const rgn = r.user?.region ?? "未知";
    if (!regionMap.has(rgn)) regionMap.set(rgn, { issues: [], adoptionRates: [] });
    const slot = regionMap.get(rgn)!;
    slot.issues.push(r.total_issues ?? 0);
    const ar = extractAdoptionRate(r);
    if (ar !== null) slot.adoptionRates.push(ar);
  }

  const allRegions: RegionBar[] = Array.from(regionMap.entries())
    .sort((a, b) => b[1].issues.length - a[1].issues.length)
    .map(([rgn, v]) => ({
      region: rgn,
      totalRuns: v.issues.length,
      avgIssues: safeAvg(v.issues),
      avgAdoptionRate: safeAvg(v.adoptionRates),
    }));

  return { kpi, ranking, allRegions };
}

// ────────────────────────────────────────────────────────────────────
// 子组件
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
// Page
// ────────────────────────────────────────────────────────────────────

interface SearchParams {
  region?: string;
  range?: string;
}

export default async function AdminRegionPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const authResult = await requirePermission("module:region");
  if (!authResult.ok) {
    redirect("/");
  }

  // R2 region_pm: 锁定到自己的 region
  const session = authResult.session as Session & {
    user: { region?: string | null; role?: string };
  };
  const userRegion = session.user.region ?? null;
  const isAdmin = session.user.role === "admin" || session.user.role === "director";

  // 当前展示大区: admin/director 可选,region_pm 锁定
  const selectedRegion =
    isAdmin && searchParams.region && searchParams.region !== "all"
      ? searchParams.region
      : (userRegion ?? "全部");

  const range: TimeRange =
    (searchParams.range as TimeRange | undefined) === "week"
      ? "week"
      : (searchParams.range as TimeRange | undefined) === "quarter"
      ? "quarter"
      : "month";

  // 若没有 region 信息,降级展示提示而不是报错
  const hasRegion = Boolean(selectedRegion && selectedRegion !== "全部");

  const { kpi, ranking, allRegions } = hasRegion
    ? await loadRegionStats(selectedRegion, range)
    : { kpi: null, ranking: [], allRegions: [] };

  // 格式化
  const fmtNum = (n: number) => n.toLocaleString("zh-CN");
  const fmtPct = (n: number | null) =>
    n !== null ? `${(n * 100).toFixed(1)}%` : "—";
  const fmtFixed = (n: number | null) =>
    n !== null ? n.toFixed(1) : "—";

  // 同比 delta
  let deltaLabel: string | undefined;
  let deltaDir: "up" | "down" | "flat" | undefined;
  if (
    kpi &&
    kpi.avgIssues !== null &&
    kpi.prevAvgIssues !== null &&
    kpi.prevAvgIssues !== 0
  ) {
    const diff = kpi.avgIssues - kpi.prevAvgIssues;
    const pct = ((diff / kpi.prevAvgIssues) * 100).toFixed(1);
    if (Math.abs(diff) < 0.01) {
      deltaDir = "flat";
      deltaLabel = "与上期持平";
    } else if (diff < 0) {
      deltaDir = "up"; // 问题减少 = good
      deltaLabel = `vs 上期 ${pct}%`;
    } else {
      deltaDir = "down"; // 问题增加 = bad
      deltaLabel = `vs 上期 +${pct}%`;
    }
  }

  // bar chart 最大检测数
  const maxRuns = allRegions[0]?.totalRuns ?? 1;

  return (
    <div className="page">
      {/* 页头 */}
      <div className="page-head">
        <div>
          <h1 className="page-title">大区运营</h1>
          <p className="page-sub">
            {hasRegion ? `当前大区：${selectedRegion}` : "请先绑定大区或由管理员分配"}
          </p>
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
        {/* 依赖 Agent N: RegionFilter，R2 锁定到自己 region */}
        <RegionFilter
          current={selectedRegion}
          lockedTo={isAdmin ? undefined : (userRegion ?? undefined)}
        />
        {/* 依赖 Agent N: TimeRangePicker */}
        <TimeRangePicker current={range} />
      </div>

      {/* 无大区提示 */}
      {!hasRegion && (
        <div
          className="panel"
          style={{ textAlign: "center", padding: 40, color: "var(--ink-3)", fontSize: 14 }}
        >
          当前账户未绑定大区，请联系管理员设置 region 字段后刷新。
        </div>
      )}

      {/* ── 当前大区 KPI ── */}
      {hasRegion && kpi && (
        <>
          <div className="kpi-grid">
            <KpiCard
              label="检测数"
              value={fmtNum(kpi.totalRuns)}
              sub="次"
            />
            <KpiCard
              label="平均问题数"
              value={fmtFixed(kpi.avgIssues)}
              sub="个/次"
              delta={deltaLabel}
              deltaDir={deltaDir}
            />
            <KpiCard
              label="平均采纳率"
              value={fmtPct(kpi.avgAdoptionRate)}
            />
            <KpiCard
              label="同比上期变化"
              value={
                kpi.avgIssues !== null && kpi.prevAvgIssues !== null && kpi.prevAvgIssues !== 0
                  ? `${(
                      ((kpi.avgIssues - kpi.prevAvgIssues) / kpi.prevAvgIssues) *
                      100
                    ).toFixed(1)}%`
                  : "—"
              }
              deltaDir={deltaDir}
            />
          </div>

          {/* ── 个人排名 Top 10 ── */}
          <div className="section-title" style={{ marginTop: 8 }}>
            大区售前个人排名 · Top 10
          </div>
          <div className="panel" style={{ padding: 0, overflow: "hidden", marginBottom: 20 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>#</th>
                  <th>用户</th>
                  <th style={{ textAlign: "right" }}>检测数</th>
                  <th style={{ textAlign: "right" }}>平均问题数</th>
                  <th style={{ textAlign: "right" }}>采纳率</th>
                </tr>
              </thead>
              <tbody>
                {ranking.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      style={{
                        textAlign: "center",
                        padding: 32,
                        color: "var(--ink-3)",
                      }}
                    >
                      当前周期暂无数据
                    </td>
                  </tr>
                ) : (
                  ranking.map((person, i) => (
                    <tr key={person.userId}>
                      <td
                        className="mono"
                        style={{ color: "var(--ink-3)", fontSize: 12 }}
                      >
                        {i + 1}
                      </td>
                      <td>
                        <b>{person.name}</b>
                        {person.email && (
                          <span
                            className="muted-2"
                            style={{ fontSize: 11, marginLeft: 6 }}
                          >
                            {person.email}
                          </span>
                        )}
                      </td>
                      <td className="mono tnum" style={{ textAlign: "right" }}>
                        {fmtNum(person.runCount)}
                      </td>
                      <td className="mono tnum" style={{ textAlign: "right" }}>
                        {fmtFixed(person.avgIssues)}
                      </td>
                      <td className="mono tnum" style={{ textAlign: "right" }}>
                        {fmtPct(person.avgAdoptionRate)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* ── 大区横向对比 bar ── */}
          <div className="section-title">大区横向对比</div>
          <div className="panel" style={{ marginBottom: 20 }}>
            {allRegions.length === 0 ? (
              <div
                style={{
                  padding: "20px 0",
                  textAlign: "center",
                  color: "var(--ink-3)",
                  fontSize: 13,
                }}
              >
                暂无跨大区数据
              </div>
            ) : (
              allRegions.map((r) => {
                const isHighlighted = r.region === selectedRegion;
                const fillPct = Math.round((r.totalRuns / maxRuns) * 100);
                return (
                  <div
                    key={r.region}
                    className="hit-bar-row"
                    style={
                      isHighlighted
                        ? {
                            background: "color-mix(in srgb, var(--accent) 8%, transparent)",
                            borderRadius: "var(--r-sm)",
                            margin: "0 -8px",
                            padding: "8px 8px",
                          }
                        : undefined
                    }
                  >
                    <div className="id" style={{ fontSize: 11.5 }}>
                      {isHighlighted ? "▶" : ""}
                    </div>
                    <div className="lbl">
                      <span
                        style={{
                          minWidth: 80,
                          maxWidth: 160,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          fontWeight: isHighlighted ? 600 : 400,
                          color: isHighlighted ? "var(--ink)" : undefined,
                        }}
                      >
                        {r.region}
                      </span>
                      <div className="bar" style={{ flex: 1 }}>
                        <div
                          className="fill"
                          style={{
                            width: `${fillPct}%`,
                            background: isHighlighted
                              ? "var(--accent)"
                              : "var(--ink)",
                          }}
                        />
                      </div>
                    </div>
                    <div className="n">
                      {fmtNum(r.totalRuns)} 次
                      <span
                        className="muted-2"
                        style={{ fontSize: 10.5, marginLeft: 4 }}
                      >
                        avg {fmtFixed(r.avgIssues)} 问题
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
