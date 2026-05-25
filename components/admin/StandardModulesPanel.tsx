"use client";

/**
 * StandardModulesPanel —— /admin/standard-modules 主面板 (Client Component)
 *
 * 2 tabs (query param 切换):
 *   - "已发布标准模块" (modules,默认):列表显示 name / version / description / promoted_at / 是否上架 / [查看 markdown]
 *   - "候选模式" (candidates):按 reuse_count desc 显示 name / N/199 / 行业 / 状态 / [审批] [拒绝]
 *
 * 行点击展开 → 显示 markdown content + 操作按钮(候选 tab)。
 * 模块行 [查看 markdown] 弹同款抽屉。
 *
 * 数据流:
 *   - SSR 给 initial 数据
 *   - 切 tab 不重拉(initial 已有);执行操作 (promote / reject / 上下线) 后调 mutate 重拉对应列表
 */

import * as React from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

// 与 prisma enum 同步
type PatternStatus = "pending" | "promoted" | "rejected";

export interface ModuleRow {
  id: string;
  name: string;
  version: string;
  description: string;
  is_active: boolean;
  promoted_at: string;
  promoted_by: string;
  candidate_topic: string | null;
  usage_count: number;
  last_used_at: string | null;
  owner_name: string | null;
}

export interface CandidateRow {
  id: string;
  name: string;
  topic: string;
  reuse_count: number;
  industries: string[] | null;
  status: PatternStatus;
  source_files_count: number;
  created_at: string;
  promoted_to: string | null;
}

interface ModuleListResp {
  items: ModuleRow[];
}
interface CandidateListResp {
  items: CandidateRow[];
}

const STATUS_LABEL: Record<PatternStatus, string> = {
  pending: "待审核",
  promoted: "已晋升",
  rejected: "已拒绝",
};
const STATUS_COLOR: Record<PatternStatus, string> = {
  pending: "var(--warn)",
  promoted: "var(--ok)",
  rejected: "var(--ink-3)",
};

interface Props {
  initialModules: ModuleRow[];
  initialCandidates: CandidateRow[];
  pendingCount: number;
  activeModuleCount: number;
}

type TabKey = "modules" | "candidates";

export function StandardModulesPanel(props: Props) {
  const searchParams = useSearchParams();
  const tabFromUrl = searchParams.get("tab");
  const [tab, setTab] = React.useState<TabKey>(
    tabFromUrl === "candidates" ? "candidates" : "modules",
  );
  React.useEffect(() => {
    if (tabFromUrl === "candidates") setTab("candidates");
  }, [tabFromUrl]);
  const [drawer, setDrawer] = React.useState<
    | { kind: "module"; id: string }
    | { kind: "candidate"; id: string }
    | null
  >(null);

  // SWR 后续重拉 (操作后 mutate 用);initial 阶段不发请求
  const { data: modulesData, mutate: mutateModules } = useSWR<ModuleListResp>(
    "/api/admin/standard-modules",
    swrFetcher,
    { revalidateOnFocus: false, fallbackData: { items: props.initialModules } },
  );
  const { data: candidatesData, mutate: mutateCandidates } = useSWR<CandidateListResp>(
    "/api/admin/pattern-candidates",
    swrFetcher,
    { revalidateOnFocus: false, fallbackData: { items: props.initialCandidates } },
  );

  const modules = modulesData?.items ?? props.initialModules;
  const candidates = candidatesData?.items ?? props.initialCandidates;

  const activeModules = modules.filter((m) => m.is_active).length;
  const pendingCandidates = candidates.filter((c) => c.status === "pending").length;

  return (
    <div className="page">
      {/* KPI strip */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 22 }}>
        {[
          { k: "在用标准模块", v: String(activeModules), unit: "个", color: "var(--sage)" },
          { k: "总模块", v: String(modules.length), unit: "个", color: "var(--ink)" },
          { k: "待审核候选", v: String(pendingCandidates), unit: "个", color: "var(--terra)" },
          { k: "总候选", v: String(candidates.length), unit: "条", color: "var(--ink)" },
        ].map((kpi) => (
          <div key={kpi.k} className="at-card" style={{ padding: "18px 22px" }}>
            <div className="at-card-eyebrow">{kpi.k}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 48, fontWeight: 400, lineHeight: 1, letterSpacing: "-0.03em", color: kpi.color, marginTop: 6 }}>
              {kpi.v}
            </div>
            <div className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 4 }}>{kpi.unit}</div>
          </div>
        ))}
      </section>

      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STANDARDS · 标准系统</span>
          </div>
          <h1 className="at-h2" style={{ fontSize: 28 }}>
            <em>模式库</em>与候选审核
          </h1>
        </div>
      </div>

      {/* tabs */}
      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <button
          type="button"
          className={`at-btn ${tab === "modules" ? "at-btn-active" : ""}`}
          onClick={() => setTab("modules")}
          style={{ padding: "8px 18px", fontSize: 13 }}
        >
          已发布标准模块
          <span className="mono" style={{ fontSize: 11, opacity: 0.7, marginLeft: 6 }}>{modules.length}</span>
        </button>
        <button
          type="button"
          className={`at-btn ${tab === "candidates" ? "at-btn-active" : ""}`}
          onClick={() => setTab("candidates")}
          style={{ padding: "8px 18px", fontSize: 13 }}
        >
          待审核候选模式
          {pendingCandidates > 0 && (
            <span style={{ marginLeft: 6, background: "var(--terra)", color: "oklch(1 0 0)", borderRadius: 999, padding: "1px 7px", fontSize: 10.5 }}>{pendingCandidates}</span>
          )}
        </button>
      </div>

      {tab === "modules" ? (
        <ModulesTable
          rows={modules}
          onView={(id) => setDrawer({ kind: "module", id })}
          onToggleActive={async (id, next) => {
            await fetch(`/api/admin/standard-modules/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ is_active: next }),
            });
            mutateModules();
          }}
        />
      ) : (
        <CandidatesTable
          rows={candidates}
          onView={(id) => setDrawer({ kind: "candidate", id })}
          onPromote={async (id) => {
            const res = await fetch(`/api/admin/pattern-candidates/${id}/promote`, {
              method: "POST",
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
              alert(`晋升失败: ${j.error ?? res.status} ${j.message ?? ""}`);
              return;
            }
            await Promise.all([mutateCandidates(), mutateModules()]);
            // 切到模块 tab 让用户看到刚生成的标准模块
            setTab("modules");
          }}
          onReject={async (id) => {
            if (!confirm("确定拒绝这个候选模式?(后续可恢复为待审核)")) return;
            const res = await fetch(`/api/admin/pattern-candidates/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ status: "rejected" }),
            });
            if (!res.ok) {
              alert(`拒绝失败: ${res.status}`);
              return;
            }
            mutateCandidates();
          }}
          onRestore={async (id) => {
            const res = await fetch(`/api/admin/pattern-candidates/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ status: "pending" }),
            });
            if (!res.ok) {
              alert(`恢复失败: ${res.status}`);
              return;
            }
            mutateCandidates();
          }}
        />
      )}

      {drawer && (
        <DetailDrawer
          drawer={drawer}
          onClose={() => setDrawer(null)}
        />
      )}
    </div>
  );
}

/** 相对时间辅助 */
function relativeTime(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "刚刚";
  if (mins < 60) return `${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  const months = Math.floor(days / 30);
  return `${months} 个月前`;
}

const SIX_MONTHS_MS = 6 * 30 * 24 * 60 * 60 * 1000;

function isLowUsage(m: ModuleRow): boolean {
  if (m.usage_count >= 3) return false;
  if (!m.last_used_at) return true; // 从未使用也算低
  return Date.now() - new Date(m.last_used_at).getTime() > SIX_MONTHS_MS;
}

// ============================================================ Modules ===

type ModuleSortKey = "usage_count" | "promoted_at";

function ModulesTable({
  rows,
  onView,
  onToggleActive,
}: {
  rows: ModuleRow[];
  onView: (id: string) => void;
  onToggleActive: (id: string, next: boolean) => void;
}) {
  const [sortKey, setSortKey] = React.useState<ModuleSortKey>("usage_count");
  const [sortDir, setSortDir] = React.useState<"asc" | "desc">("desc");

  function toggleSort(key: ModuleSortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const sorted = [...rows].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "usage_count") {
      cmp = a.usage_count - b.usage_count;
    } else {
      cmp = new Date(a.promoted_at).getTime() - new Date(b.promoted_at).getTime();
    }
    return sortDir === "desc" ? -cmp : cmp;
  });

  function SortHead({ label, k }: { label: string; k: ModuleSortKey }) {
    const active = sortKey === k;
    return (
      <button
        type="button"
        onClick={() => toggleSort(k)}
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          fontWeight: active ? 700 : 500,
          color: active ? "var(--accent-strong)" : "inherit",
          padding: 0,
          fontSize: "inherit",
        }}
      >
        {label} {active ? (sortDir === "desc" ? "↓" : "↑") : ""}
      </button>
    );
  }

  return (
    <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
      <table className="at-tbl tbl">
        <thead>
          <tr>
            <th style={{ width: "26%" }}>名称</th>
            <th style={{ width: "6%" }}>版本</th>
            <th style={{ width: "22%" }}>描述</th>
            <th style={{ width: "10%", textAlign: "right" }}>
              <SortHead label="使用次数" k="usage_count" />
            </th>
            <th style={{ width: "10%" }}>最后使用</th>
            <th style={{ width: "8%" }}>负责人</th>
            <th style={{ width: "8%" }}>
              <SortHead label="晋升时间" k="promoted_at" />
            </th>
            <th style={{ width: "10%", textAlign: "right" }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={8} style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)" }}>
                还没有已发布的标准模块 — 切到「待审核候选模式」选一条 [审批] 即可
              </td>
            </tr>
          ) : (
            sorted.map((m) => {
              const lowUse = isLowUsage(m);
              return (
              <tr
                key={m.id}
                style={lowUse ? { background: "oklch(0.97 0.03 25 / 0.6)" } : undefined}
                title={lowUse ? "低使用候选审查：使用次数 < 3 且 6 个月以上未引用" : undefined}
              >
                <td>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => onView(m.id)}
                    style={{
                      color: "var(--ink)",
                      fontWeight: 500,
                      background: "none",
                      border: 0,
                      padding: 0,
                      cursor: "pointer",
                      textAlign: "left",
                      textDecoration: "underline",
                      textUnderlineOffset: 2,
                      textDecorationColor: "var(--line-2)",
                    }}
                  >
                    {m.name}
                  </button>
                  {!m.is_active && (
                    <span className="at-tag at-tag-q" style={{ marginLeft: 8, fontSize: 10, padding: "1px 6px" }}>
                      已下线
                    </span>
                  )}
                  {lowUse && (
                    <span className="at-tag at-tag-high" style={{ marginLeft: 6, fontSize: 10, padding: "1px 6px" }} title="低使用候选审查">
                      低使用
                    </span>
                  )}
                </td>
                <td className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)" }}>{m.version}</td>
                <td style={{ fontSize: 12, color: "var(--ink-2)" }}>{m.description}</td>
                <td
                  className="mono"
                  style={{
                    textAlign: "right",
                    fontWeight: 600,
                    color: m.usage_count === 0 ? "var(--ink-4)" : m.usage_count < 3 ? "var(--high)" : "var(--ok)",
                  }}
                >
                  {m.usage_count}
                </td>
                <td style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                  {m.last_used_at
                    ? relativeTime(m.last_used_at)
                    : <span style={{ color: "var(--ink-4)" }}>—</span>}
                </td>
                <td style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                  {m.owner_name ?? <span style={{ color: "var(--ink-4)" }}>—</span>}
                </td>
                <td className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)" }}>{m.promoted_at.slice(0, 10)}</td>
                <td style={{ textAlign: "right" }}>
                  <button
                    type="button"
                    className="at-btn"
                    onClick={() => onView(m.id)}
                    style={{ padding: "5px 12px", fontSize: 12, marginRight: 6 }}
                    title="查看完整文档"
                  >
                    查看
                  </button>
                  <button
                    type="button"
                    className="at-btn"
                    onClick={() => onToggleActive(m.id, !m.is_active)}
                    style={{ padding: "5px 12px", fontSize: 12 }}
                  >
                    {m.is_active ? "下线" : "上架"}
                  </button>
                </td>
              </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

// ========================================================= Candidates ===

function CandidatesTable({
  rows,
  onView,
  onPromote,
  onReject,
  onRestore,
}: {
  rows: CandidateRow[];
  onView: (id: string) => void;
  onPromote: (id: string) => void;
  onReject: (id: string) => void;
  onRestore: (id: string) => void;
}) {
  return (
    <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
      <table className="at-tbl tbl">
        <thead>
          <tr>
            <th style={{ width: "32%" }}>候选模式</th>
            <th style={{ width: "10%", textAlign: "right" }} title="出现频次 / 199 份样本">出现频次</th>
            <th style={{ width: "26%" }}>行业分布</th>
            <th style={{ width: "8%" }}>状态</th>
            <th style={{ width: "8%", textAlign: "right" }}>来源数</th>
            <th style={{ width: "16%", textAlign: "right" }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)" }}>
                还没有候选模式 — 跑 <code className="mono">scripts/importPatternCandidates.ts</code> 导入种子数据
              </td>
            </tr>
          ) : (
            rows.map((c) => (
              <tr key={c.id}>
                <td>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => onView(c.id)}
                    style={{
                      color: "var(--ink)",
                      fontWeight: 500,
                      background: "none",
                      border: 0,
                      padding: 0,
                      cursor: "pointer",
                      textAlign: "left",
                      textDecoration: "underline",
                      textUnderlineOffset: 2,
                      textDecorationColor: "var(--line-2)",
                    }}
                  >
                    {c.name}
                  </button>
                  <div className="mono" style={{ fontSize: 10.5, marginTop: 2, color: "var(--ink-3)" }}>
                    {c.topic}
                  </div>
                </td>
                <td className="mono" style={{ textAlign: "right", fontWeight: 600 }}>
                  {c.reuse_count}
                  <span style={{ fontWeight: 400, fontSize: 10.5, color: "var(--ink-3)" }}>{" / 199"}</span>
                </td>
                <td style={{ fontSize: 11.5, color: "var(--ink-2)" }}>
                  {c.industries && c.industries.length > 0
                    ? c.industries.slice(0, 4).join(" · ")
                    : <span style={{ color: "var(--ink-4)" }}>—</span>}
                  {c.industries && c.industries.length > 4 && (
                    <span style={{ color: "var(--ink-3)" }}> +{c.industries.length - 4}</span>
                  )}
                </td>
                <td>
                  <StatusChip status={c.status} />
                </td>
                <td className="mono" style={{ textAlign: "right", fontSize: 11.5, color: "var(--ink-3)" }}>
                  {c.source_files_count}
                </td>
                <td style={{ textAlign: "right" }}>
                  {c.status === "pending" ? (
                    <>
                      <button
                        type="button"
                        className="at-btn at-btn-solid"
                        onClick={() => onPromote(c.id)}
                        style={{ padding: "5px 12px", fontSize: 12, marginRight: 6 }}
                        title="晋升为标准模块"
                      >
                        晋升为标准
                      </button>
                      <button
                        type="button"
                        className="at-btn"
                        onClick={() => onReject(c.id)}
                        style={{ padding: "5px 12px", fontSize: 12 }}
                      >
                        拒绝
                      </button>
                    </>
                  ) : c.status === "rejected" ? (
                    <button
                      type="button"
                      className="at-btn"
                      onClick={() => onRestore(c.id)}
                      title="恢复为待审核"
                      style={{ padding: "5px 12px", fontSize: 12 }}
                    >
                      恢复
                    </button>
                  ) : (
                    <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>已晋升</span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function StatusChip({ status }: { status: PatternStatus }) {
  const cls: Record<PatternStatus, string> = {
    pending: "at-tag-mid",
    promoted: "at-tag-ok",
    rejected: "at-tag-q",
  };
  return (
    <span className={`at-tag ${cls[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

// ========================================================== Detail drawer ===

function DetailDrawer({
  drawer,
  onClose,
}: {
  drawer: { kind: "module"; id: string } | { kind: "candidate"; id: string };
  onClose: () => void;
}) {
  const url =
    drawer.kind === "module"
      ? `/api/admin/standard-modules/${drawer.id}`
      : `/api/admin/pattern-candidates/${drawer.id}`;
  const { data, error, isLoading } = useSWR<{
    module?: { id: string; name: string; version?: string; content: string; promoted_at?: string };
    candidate?: { id: string; name: string; topic: string; content: string; reuse_count: number; source_files: unknown };
  }>(url, swrFetcher, { revalidateOnFocus: false });

  const detail = drawer.kind === "module" ? data?.module : data?.candidate;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.20 0.012 70 / 0.40)",
        zIndex: 50,
        display: "flex",
        justifyContent: "flex-end",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(720px, 92vw)",
          background: "var(--panel)",
          borderLeft: "1px solid var(--line)",
          boxShadow: "var(--shadow-pop)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 16px",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
              {detail?.name ?? (isLoading ? "加载中…" : "—")}
            </div>
            <div className="mono muted-2" style={{ fontSize: 10.5 }}>
              {drawer.kind === "module" ? "标准模块" : "候选模式"}
            </div>
          </div>
          <button type="button" className="at-btn" onClick={onClose} style={{ padding: "7px 16px", fontSize: 13 }}>关闭</button>
        </div>
        <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
          {error && (
            <div className="banner danger">加载失败:{(error as Error).message}</div>
          )}
          {!detail && !error && (
            <div className="muted">加载中…</div>
          )}
          {detail && (
            <pre
              style={{
                margin: 0,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily: "var(--font-mono)",
                fontSize: 12.5,
                lineHeight: 1.55,
                color: "var(--ink)",
              }}
            >
              {detail.content}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
