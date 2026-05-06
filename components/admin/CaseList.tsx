"use client";

import { Sprig } from "@/components/ui/Sprig";

/**
 * CaseList —— /admin/cases 列表 (P5 Phase A Task 5)
 *
 * 包含:
 *   - KPI strip: 5 列 (全部 / 已用标准 / 大量定制 / 待复盘 / 失败)
 *   - page-head: Atelier 眉 + at-h2 标题 + at-btn-solid 新建
 *   - filter chips: at-btn + at-input
 *   - 3 列 at-card 网格 (含 Sprig for standard+has_solution)
 *   - 行点击 → /admin/cases/[id]
 *   - SWR 重拉:每次 outcome chip / search / pageSize 变化触发
 *
 * Phase A 不做服务端 sort 切换 (created_at desc 固定);Phase B 加。
 * #14 行支持中键 / Cmd+Click / Ctrl+Click 新 tab 打开
 * #13 筛选状态同步到 URL query string
 */

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { CaseCreateModal } from "./CaseCreateModal";
import { ReviewMode } from "./ReviewMode";

type Outcome = "draft" | "standard" | "custom" | "failed";
type Source = "auto" | "manual";

export interface CaseRow {
  id: string;
  title: string;
  client_name: string | null;
  industry_tag: string | null;
  outcome: Outcome;
  source: Source;
  created_at: string;
  updated_at: string;
  last_accessed_at: string | null;
  archived_at: string | null;
  has_solution: boolean;
  has_run: boolean;
  reviewer: { id: string; name: string; email: string | null } | null;
  owner: { id: string; name: string; email: string | null } | null;
  standard_module: { id: string; name: string } | null;
}

export interface OutcomeCounts {
  all: number;
  draft: number;
  standard: number;
  custom: number;
  failed: number;
}

interface ListResp {
  items: Array<{
    id: string; title: string;
    client_name: string | null; industry_tag: string | null;
    outcome: Outcome; source: Source;
    created_at: string; updated_at: string;
    last_accessed_at: string | null; archived_at: string | null;
    solution_id: string | null; requirement_run_id: string | null;
    reviewer: { id: string; name: string; email: string | null } | null;
    owner: { id: string; name: string; email: string | null } | null;
    standard_module: { id: string; name: string } | null;
  }>;
  page: number; pageSize: number; total: number; archivedTotal: number;
}

interface StandardModuleOption {
  id: string;
  name: string;
}

/** 相对时间: "3 天前" 等 */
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

const OUTCOME_LABEL: Record<Outcome | "all", string> = {
  all: "全部",
  draft: "待复盘",
  standard: "已用标准模块",
  custom: "大量定制",
  failed: "失败 / 被否",
};

const OUTCOME_COLOR: Record<Outcome, string> = {
  draft: "var(--ink-3)",
  standard: "var(--ok)",
  custom: "var(--warn)",
  failed: "var(--high)",
};

interface Props {
  initial: CaseRow[];
  initialTotal: number;
  counts: OutcomeCounts;
  initialArchivedTotal?: number;
}

export function CaseList({ initial, initialTotal, counts, initialArchivedTotal = 0 }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // #13 从 URL 初始化筛选状态
  const initOutcome = (): Outcome | "all" => {
    const v = searchParams.get("outcome");
    if (v === "draft" || v === "standard" || v === "custom" || v === "failed") return v;
    return "all";
  };
  const initHasSolution = (): "all" | "yes" | "no" => {
    const v = searchParams.get("hasSol");
    if (v === "yes" || v === "no") return v;
    return "all";
  };

  const [outcomeFilter, setOutcomeFilter] = React.useState<Outcome | "all">(initOutcome);
  const [search, setSearch] = React.useState(searchParams.get("q") ?? "");
  const [searchDebounced, setSearchDebounced] = React.useState(searchParams.get("q") ?? "");
  const [hasSolution, setHasSolution] = React.useState<"all" | "yes" | "no">(initHasSolution);
  const [showArchived, setShowArchived] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [reviewModeOpen, setReviewModeOpen] = React.useState(false);
  const [standardModuleId, setStandardModuleId] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);

  // Standard modules list for the filter dropdown
  const { data: modulesData } = useSWR<{ items: StandardModuleOption[] }>(
    "/api/admin/standard-modules?active=true",
    swrFetcher,
    { revalidateOnFocus: false },
  );
  const moduleOptions: StandardModuleOption[] = modulesData?.items ?? [];

  React.useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  // #13 筛选变化时同步 URL (replace 不入 history) + 重置 page
  React.useEffect(() => {
    const qs = new URLSearchParams();
    if (outcomeFilter !== "all") qs.set("outcome", outcomeFilter);
    if (searchDebounced) qs.set("q", searchDebounced);
    if (hasSolution !== "all") qs.set("hasSol", hasSolution);
    if (showArchived) qs.set("archived", "1");
    const qstr = qs.toString();
    router.replace(qstr ? `?${qstr}` : "?", { scroll: false });
    setPage(1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcomeFilter, searchDebounced, hasSolution, showArchived]);

  // Reset page when standardModuleId changes
  React.useEffect(() => {
    setPage(1);
  }, [standardModuleId]);

  // 拼 query
  const qs = new URLSearchParams();
  if (outcomeFilter !== "all") qs.set("outcome", outcomeFilter);
  if (searchDebounced) qs.set("search", searchDebounced);
  if (hasSolution !== "all") qs.set("hasSolution", hasSolution === "yes" ? "true" : "false");
  if (showArchived) qs.set("showArchived", "true");
  if (standardModuleId) qs.set("standardModuleId", standardModuleId);
  qs.set("pageSize", "20");
  qs.set("page", String(page));

  const isInitial =
    outcomeFilter === "all" &&
    !searchDebounced &&
    hasSolution === "all" &&
    !showArchived &&
    !standardModuleId;

  const { data, error } = useSWR<ListResp>(
    isInitial ? null : `/api/admin/cases?${qs.toString()}`,
    swrFetcher,
    { revalidateOnFocus: false },
  );

  const items: CaseRow[] = isInitial
    ? initial
    : (data?.items ?? []).map((r) => ({
        id: r.id,
        title: r.title,
        client_name: r.client_name,
        industry_tag: r.industry_tag,
        outcome: r.outcome,
        source: r.source,
        created_at: r.created_at,
        updated_at: r.updated_at,
        last_accessed_at: r.last_accessed_at,
        archived_at: r.archived_at,
        has_solution: r.solution_id !== null,
        has_run: r.requirement_run_id !== null,
        reviewer: r.reviewer,
        owner: r.owner,
        standard_module: r.standard_module ?? null,
      }));

  const total = isInitial ? initialTotal : data?.total ?? 0;
  const archivedTotal = isInitial ? initialArchivedTotal : data?.archivedTotal ?? 0;
  const draftCount = counts.draft;

  return (
    <div className="page">
      {/* KPI strip — 5 列 */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, marginBottom: 28 }}>
        {[
          { k: "全部案例", v: String(counts.all), unit: "篇", color: "var(--ink)" },
          { k: "已用标准", v: String(counts.standard), unit: "占 " + (counts.all > 0 ? Math.round(counts.standard / counts.all * 100) : 0) + "%", color: "var(--sage)" },
          { k: "大量定制", v: String(counts.custom), unit: "篇", color: "oklch(0.55 0.15 70)" },
          { k: "待复盘", v: String(counts.draft), unit: "draft", color: "var(--ink-2)" },
          { k: "失败 / 被否", v: String(counts.failed), unit: "需复盘", color: "var(--terra)" },
        ].map((kpi) => (
          <div key={kpi.k} className="at-card" style={{ padding: "18px 22px" }}>
            <div className="at-card-eyebrow">{kpi.k}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 48, fontWeight: 400, lineHeight: 1, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", color: kpi.color, marginTop: 6 }}>
              {kpi.v}
            </div>
            <div className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 4 }}>{kpi.unit}</div>
          </div>
        ))}
      </section>

      {/* page-head */}
      <div className="page-head" style={{ marginBottom: 22 }}>
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>PORTFOLIO · 作品集</span>
          </div>
          <h1 className="at-h2" style={{ fontSize: 28 }}>
            <em>一座慢慢长高</em>的方案库
          </h1>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {(archivedTotal > 0 || showArchived) && (
            <button
              type="button"
              className={`at-btn ${showArchived ? "at-btn-active" : ""}`}
              onClick={() => setShowArchived((v) => !v)}
              title="显示/隐藏已归档案例"
              style={{ padding: "8px 16px", fontSize: 13 }}
            >
              {showArchived ? "隐藏已归档" : `归档 ${archivedTotal} 条`}
            </button>
          )}
          {draftCount > 0 && (
            <button
              type="button"
              className="at-btn"
              onClick={() => setReviewModeOpen(true)}
              style={{ padding: "8px 16px", fontSize: 13 }}
            >
              开始复盘（{draftCount} 条待处理）
            </button>
          )}
          <button
            type="button"
            className="at-btn at-btn-solid"
            onClick={() => setCreateOpen(true)}
            title="手动新建一条案例(不通过业务端上传走自动归档)"
            style={{ padding: "8px 16px", fontSize: 13 }}
          >
            + 手动新建案例
          </button>
        </div>
      </div>

      {/* filter chips + search */}
      <section style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 22, flexWrap: "wrap" }}>
        {(["all", "draft", "standard", "custom", "failed"] as const).map((o) => (
          <button
            key={o}
            type="button"
            className={`at-btn ${outcomeFilter === o ? "at-btn-active" : ""}`}
            onClick={() => setOutcomeFilter(o)}
            style={{ padding: "8px 16px", fontSize: 12.5 }}
          >
            {OUTCOME_LABEL[o]}
            <span className="mono" style={{ fontSize: 11, opacity: 0.7, marginLeft: 4 }}>{counts[o]}</span>
          </button>
        ))}
        <span style={{ flex: 1 }} />
        {/* Standard module filter */}
        {moduleOptions.length > 0 && (
          <select
            className="at-input"
            value={standardModuleId ?? ""}
            onChange={(e) => setStandardModuleId(e.target.value || null)}
            style={{ fontSize: 12.5, padding: "7px 10px" }}
          >
            <option value="">全部模块</option>
            {moduleOptions.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        )}
        <div style={{ display: "flex", gap: 6 }}>
          {(["all", "yes", "no"] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`at-btn ${hasSolution === v ? "at-btn-active" : ""}`}
              onClick={() => setHasSolution(v)}
              title="是否已挂方案"
              style={{ padding: "7px 13px", fontSize: 12 }}
            >
              {v === "all" ? "方案:全部" : v === "yes" ? "已挂" : "未挂"}
            </button>
          ))}
        </div>
        <input
          className="at-input"
          type="text"
          placeholder="搜索案例 / 客户 / 行业…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flexBasis: 260, fontSize: 13 }}
        />
      </section>

      {error && (
        <div className="banner danger" style={{ marginBottom: 12 }}>
          加载失败:{(error as Error).message}
        </div>
      )}

      {/* Card grid — 3 columns */}
      {items.length === 0 ? (
        <div className="at-card" style={{ textAlign: "center", padding: "48px 20px", color: "var(--ink-3)" }}>
          {isInitial ? "还没有案例 — 业务端审核通过的需求会自动归档进来,也可以点上方 [+ 手动新建案例]" : "没有匹配的结果"}
        </div>
      ) : (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
          {items.map((r) => {
            const detailHref = `/admin/cases/${r.id}`;
            const isArchived = r.archived_at != null;
            const TAG_CLASS: Record<Outcome, string> = {
              draft: "at-tag-q",
              standard: "at-tag-ok",
              custom: "at-tag-mid",
              failed: "at-tag-fail",
            };
            return (
              <article
                key={r.id}
                className="at-card"
                style={{
                  display: "flex", flexDirection: "column", gap: 12, minHeight: 220,
                  position: "relative", overflow: "hidden",
                  opacity: isArchived ? 0.65 : 1,
                  cursor: "pointer",
                }}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey) {
                    window.open(detailHref, "_blank");
                  } else {
                    router.push(detailHref);
                  }
                }}
                onAuxClick={(e) => {
                  if (e.button === 1) window.open(detailHref, "_blank");
                }}
              >
                {r.outcome === "standard" && r.has_solution && (
                  <div style={{ position: "absolute", top: 14, right: 16, opacity: 0.7 }}>
                    <Sprig size={14} />
                  </div>
                )}
                <header style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                  <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>{r.id.slice(0, 12)}</span>
                  <span className={`at-tag ${TAG_CLASS[r.outcome]}`}>{OUTCOME_LABEL[r.outcome]}</span>
                </header>
                <h3 style={{
                  fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 400,
                  letterSpacing: "-0.015em", margin: 0, lineHeight: 1.2,
                  fontVariationSettings: '"opsz" 96, "SOFT" 50',
                }}>
                  <Link
                    href={detailHref}
                    onClick={(e) => e.stopPropagation()}
                    style={{ color: "inherit", textDecoration: "none" }}
                  >
                    {r.title}
                  </Link>
                  {isArchived && (
                    <span className="mono" style={{ marginLeft: 6, fontSize: 10, color: "oklch(0.55 0.12 55)", border: "1px dashed oklch(0.75 0.12 55)", borderRadius: 3, padding: "0 4px" }}>
                      已归档
                    </span>
                  )}
                </h3>
                <div style={{
                  fontFamily: "var(--font-display)", fontStyle: "italic",
                  fontSize: 14, lineHeight: 1.5, color: "var(--ink-2)",
                  borderLeft: "2px solid var(--line-2)", paddingLeft: 12,
                }}>
                  「{r.client_name ?? "—"}」
                </div>
                <div style={{ flex: 1 }} />
                <footer style={{
                  display: "flex", justifyContent: "space-between", alignItems: "end",
                  borderTop: "1px solid var(--line)", paddingTop: 12, fontSize: 12,
                }}>
                  <div>
                    <div className="mono" style={{ fontSize: 9.5, letterSpacing: "0.20em", color: "var(--ink-4)", textTransform: "uppercase" }}>归档</div>
                    <div>
                      <em style={{ fontFamily: "var(--font-display)", fontSize: 15 }}>{r.owner?.name ?? r.reviewer?.name ?? "—"}</em>
                      <span style={{ color: "var(--ink-3)", marginLeft: 6 }}>· {r.created_at.slice(0, 10)}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="mono" style={{ fontSize: 9.5, letterSpacing: "0.20em", color: "var(--ink-4)", textTransform: "uppercase" }}>
                      {r.source === "auto" ? "自动归档" : "手动新建"}
                    </div>
                    <div style={{
                      fontFamily: "var(--font-display)", fontSize: 22, lineHeight: 1,
                      color: r.has_solution ? "var(--sage)" : "var(--ink-3)",
                      fontVariantNumeric: "tabular-nums",
                    }}>
                      {r.has_solution ? "✓" : "○"}
                    </div>
                  </div>
                </footer>
                {r.standard_module && (
                  <span
                    className="mono"
                    style={{
                      fontSize: 10,
                      color: "var(--sage)",
                      border: "1px solid var(--sage)",
                      borderRadius: 3,
                      padding: "1px 5px",
                      alignSelf: "flex-start",
                    }}
                  >
                    {r.standard_module.name}
                  </span>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Pagination */}
      {!isInitial && data && data.total > 20 && (
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16 }}>
          <button
            type="button"
            className="at-btn"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
            style={{ padding: "6px 14px", fontSize: 12 }}
          >
            ← 上一页
          </button>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)", alignSelf: "center" }}>
            第 {page} 页 / 共 {Math.ceil(data.total / 20)} 页
          </span>
          <button
            type="button"
            className="at-btn"
            disabled={page * 20 >= data.total}
            onClick={() => setPage((p) => p + 1)}
            style={{ padding: "6px 14px", fontSize: 12 }}
          >
            下一页 →
          </button>
        </div>
      )}

      {!isInitial && data && data.total <= 20 && (
        <div className="mono" style={{ marginTop: 10, fontSize: 11, color: "var(--ink-3)" }}>
          匹配 {data.total} 条,显示前 {items.length} 条
        </div>
      )}
      {isInitial && initial.length === 20 && total > 20 && (
        <div className="mono" style={{ marginTop: 10, fontSize: 11, color: "var(--ink-3)" }}>
          仅显示最近 20 条 — 用筛选 / 搜索查看更多
        </div>
      )}

      {createOpen && (
        <CaseCreateModal
          onClose={() => setCreateOpen(false)}
          onCreated={(caseId) => {
            setCreateOpen(false);
            window.location.href = `/admin/cases/${caseId}`;
          }}
        />
      )}
      {reviewModeOpen && (
        <ReviewMode
          onClose={(didSave) => {
            setReviewModeOpen(false);
            if (didSave) {
              router.refresh();
            }
          }}
        />
      )}
    </div>
  );
}

function OutcomeChip({ outcome }: { outcome: Outcome }) {
  const TAG_CLASS: Record<Outcome, string> = {
    draft: "at-tag-q",
    standard: "at-tag-ok",
    custom: "at-tag-mid",
    failed: "at-tag-fail",
  };
  return (
    <span className={`at-tag ${TAG_CLASS[outcome]}`}>
      {OUTCOME_LABEL[outcome]}
    </span>
  );
}

// Keep OUTCOME_COLOR for potential future use
void OUTCOME_COLOR;
void relativeTime;
// OutcomeChip kept for potential table-view toggle
void OutcomeChip;
