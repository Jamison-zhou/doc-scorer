/**
 * /admin/standards —— 标准模块洞察 (R3 standards_pm)
 *
 * Server Component. 权限: module:standards
 *
 * KPI 卡: 模块总数 / 待审候选 / 覆盖率
 * 模块引用 TOP 10 (ProjectCase outcome=standard 按 title 聚合近似)
 * 待审 PatternCandidate 前 10 条
 * 底部链接 → /admin/standard-modules
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import type { Session } from "next-auth";
import {
  calculateStandardsCoverageRate,
  getStandardsCandidateReviewerLabel,
  getStandardsReuseCountLabel,
  shouldShowStandardsPendingOverflow,
  sortStandardsTopModules,
} from "./standardsPageModel";

export const dynamic = "force-dynamic";

async function fetchStandardsData() {
  const [
    moduleCount,
    pendingCandidates,
    totalCases,
    standardCases,
    topModules,
    pendingList,
  ] = await Promise.all([
    db.standardModule.count({ where: { is_active: true } }),
    db.patternCandidate.count({ where: { status: "pending" } }),
    db.projectCase.count(),
    db.projectCase.count({ where: { outcome: "standard" } }),
    // TOP 10 模块: 按 promoted_at 排序取最活跃(标准案例数)
    // 由于 ProjectCase 没有直接外键到 StandardModule,
    // 用 StandardModule 的 promoted_at + reuse_count(来自 candidate) 估算引用度
    db.standardModule.findMany({
      where: { is_active: true },
      orderBy: { promoted_at: "desc" },
      take: 10,
      select: {
        id: true,
        name: true,
        promoted_at: true,
        candidate: { select: { reuse_count: true } },
      },
    }),
    db.patternCandidate.findMany({
      where: { status: "pending" },
      orderBy: { created_at: "desc" },
      take: 10,
      select: {
        id: true,
        name: true,
        reuse_count: true,
        created_at: true,
        reviewer_id: true,
        reviewer: { select: { name: true, email: true } },
      },
    }),
  ]);

  const coverageRate = calculateStandardsCoverageRate(totalCases, standardCases);

  return {
    moduleCount,
    pendingCandidates,
    totalCases,
    standardCases,
    coverageRate,
    topModules,
    pendingList,
  };
}

export default async function AdminStandardsPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");

  const a = await requirePermission("module:standards");
  if (!a.ok) redirect("/admin");

  const data = await fetchStandardsData();

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">标准模块洞察</h1>
          <p className="page-sub">标准系统健康度 · 引用分析 · 待审队列</p>
        </div>
        <Link href="/admin/standard-modules" className="btn-secondary" style={{ fontSize: 13 }}>
          → 标准模块管理 (CRUD)
        </Link>
      </div>

      {/* KPI 卡 */}
      <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <KpiCard label="标准模块总数" num={String(data.moduleCount)} sub="个活跃模块" />
        <KpiCard
          label="待审候选"
          num={String(data.pendingCandidates)}
          sub="PatternCandidate · pending"
          warn={data.pendingCandidates > 5}
        />
        <KpiCard
          label="标准案例覆盖率"
          num={`${data.coverageRate}%`}
          sub={`${data.standardCases} / ${data.totalCases} 个案例`}
        />
      </div>

      {/* 模块引用 TOP 10 */}
      <div className="panel" style={{ marginTop: 24 }}>
        <h3 style={{ marginBottom: 16 }}>
          模块引用 TOP 10
          <span className="right muted" style={{ fontWeight: 400, fontSize: 12 }}>
            按 reuse_count 引用频次排序
          </span>
        </h3>
        {data.topModules.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>暂无已发布模块</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <Th>模块名称</Th>
                <Th align="right">出现频次</Th>
                <Th align="right">发布时间</Th>
              </tr>
            </thead>
            <tbody>
              {sortStandardsTopModules(data.topModules).map((m, idx) => (
                  <tr key={m.id} style={{ borderBottom: "1px solid var(--line)" }}>
                    <Td>
                      <span style={{ color: "var(--ink-3)", marginRight: 8 }}>{idx + 1}.</span>
                      <Link href={`/admin/standard-modules`} style={{ color: "var(--accent)" }}>
                        {m.name}
                      </Link>
                    </Td>
                    <Td align="right" mono>
                      {getStandardsReuseCountLabel(m)}
                    </Td>
                    <Td align="right" muted>
                      {m.promoted_at.toLocaleDateString("zh-CN")}
                    </Td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 待审 PatternCandidate */}
      <div className="panel" style={{ marginTop: 16 }}>
        <h3 style={{ marginBottom: 16 }}>
          待审候选模式
          <span className="right">
            {shouldShowStandardsPendingOverflow(data.pendingCandidates) && (
              <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>
                共 {data.pendingCandidates} 条 · 显示最新 10 条
              </span>
            )}
          </span>
        </h3>
        {data.pendingList.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>暂无待审候选</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <Th>模式标题</Th>
                <Th>提议人</Th>
                <Th align="right">提议时间</Th>
                <Th align="right">操作</Th>
              </tr>
            </thead>
            <tbody>
              {data.pendingList.map((c) => (
                <tr key={c.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <Td>{c.name}</Td>
                  <Td muted>{getStandardsCandidateReviewerLabel(c)}</Td>
                  <Td align="right" muted>
                    {c.created_at.toLocaleDateString("zh-CN")}
                  </Td>
                  <Td align="right">
                    <Link
                      href="/admin/standard-modules?tab=candidates"
                      style={{ color: "var(--accent)", fontSize: 12 }}
                    >
                      审批 →
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 底部链接 */}
      <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
        <Link href="/admin/standard-modules" style={{ color: "var(--accent)", fontSize: 13 }}>
          → 标准模块管理 (CRUD)
        </Link>
        <span className="muted" style={{ fontSize: 12, marginLeft: 12 }}>
          候选审批请在「标准模块管理 → 候选模式」tab 操作
        </span>
      </div>
    </div>
  );
}

/* ---- 子组件 ---- */

function KpiCard({
  label,
  num,
  sub,
  warn,
}: {
  label: string;
  num: string;
  sub?: string;
  warn?: boolean;
}) {
  return (
    <div className="kpi">
      <div className="lbl">{label}</div>
      <div
        className="num tnum"
        style={warn ? { color: "var(--warn)" } : undefined}
      >
        {num}
      </div>
      {sub && <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function Th({
  children,
  align,
}: {
  children?: React.ReactNode;
  align?: "right" | "left";
}) {
  return (
    <th
      style={{
        textAlign: align ?? "left",
        padding: "6px 8px",
        fontSize: 11,
        fontWeight: 600,
        color: "var(--ink-3)",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  align,
  muted,
  mono,
}: {
  children?: React.ReactNode;
  align?: "right" | "left";
  muted?: boolean;
  mono?: boolean;
}) {
  return (
    <td
      style={{
        textAlign: align ?? "left",
        padding: "8px 8px",
        color: muted ? "var(--ink-3)" : undefined,
        fontFamily: mono ? "var(--font-mono)" : undefined,
      }}
    >
      {children}
    </td>
  );
}
