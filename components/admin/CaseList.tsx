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
import {
  buildCaseListApiQueryString,
  buildCaseListKpis,
  buildCaseListUrlQueryString,
  CASE_LIST_HAS_SOLUTION_FILTERS,
  CASE_LIST_OUTCOME_COLOR,
  CASE_LIST_OUTCOME_FILTERS,
  getCaseListOutcomeLabel,
  getCaseListOutcomeTagClass,
  isCaseListInitialRequest,
  mapCaseListApiItems,
  parseCaseListHasSolutionFilter,
  parseCaseListOutcomeFilter,
  relativeCaseTime,
  type CaseListResponse,
  type CaseRow,
  type Outcome,
  type OutcomeCounts,
  type StandardModuleOption,
} from "./caseListModel";

export type { CaseRow, OutcomeCounts } from "./caseListModel";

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
  const [outcomeFilter, setOutcomeFilter] = React.useState(() =>
    parseCaseListOutcomeFilter(searchParams.get("outcome")),
  );
  const [search, setSearch] = React.useState(searchParams.get("q") ?? "");
  const [searchDebounced, setSearchDebounced] = React.useState(searchParams.get("q") ?? "");
  const [hasSolution, setHasSolution] = React.useState(() =>
    parseCaseListHasSolutionFilter(searchParams.get("hasSol")),
  );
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
    const qstr = buildCaseListUrlQueryString({ outcomeFilter, searchDebounced, hasSolution, showArchived });
    router.replace(qstr ? `?${qstr}` : "?", { scroll: false });
    setPage(1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcomeFilter, searchDebounced, hasSolution, showArchived]);

  // Reset page when standardModuleId changes
  React.useEffect(() => {
    setPage(1);
  }, [standardModuleId]);

  const apiQueryString = buildCaseListApiQueryString({
    outcomeFilter,
    searchDebounced,
    hasSolution,
    showArchived,
    standardModuleId,
    page,
  });

  const isInitial = isCaseListInitialRequest({
    outcomeFilter,
    searchDebounced,
    hasSolution,
    showArchived,
    standardModuleId,
    page,
  });

  const shouldFetch = !isInitial;
  const { data, error } = useSWR<CaseListResponse>(
    shouldFetch ? `/api/admin/cases?${apiQueryString}` : null,
    swrFetcher,
    { revalidateOnFocus: false },
  );

  const totalCount = shouldFetch ? (data?.total ?? initialTotal) : initialTotal;

  const items: CaseRow[] = isInitial ? initial : mapCaseListApiItems(data?.items ?? []);

  const total = isInitial ? initialTotal : data?.total ?? 0;
  const archivedTotal = isInitial ? initialArchivedTotal : data?.archivedTotal ?? 0;
  const draftCount = counts.draft;

  return (
    <div className="page">
      {/* KPI strip — 5 列 */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, marginBottom: 28 }}>
        {buildCaseListKpis(counts).map((kpi) => (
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
        {CASE_LIST_OUTCOME_FILTERS.map((o) => (
          <button
            key={o}
            type="button"
            className={`at-btn ${outcomeFilter === o ? "at-btn-active" : ""}`}
            onClick={() => setOutcomeFilter(o)}
            style={{ padding: "8px 16px", fontSize: 12.5 }}
          >
            {getCaseListOutcomeLabel(o)}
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
          {CASE_LIST_HAS_SOLUTION_FILTERS.map((v) => (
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
                  <span className={`at-tag ${getCaseListOutcomeTagClass(r.outcome)}`}>
                    {getCaseListOutcomeLabel(r.outcome)}
                  </span>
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
      {totalCount > 20 && (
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
            第 {page} 页 / 共 {Math.ceil(totalCount / 20)} 页
          </span>
          <button
            type="button"
            className="at-btn"
            disabled={page * 20 >= totalCount}
            onClick={() => setPage((p) => p + 1)}
            style={{ padding: "6px 14px", fontSize: 12 }}
          >
            下一页 →
          </button>
        </div>
      )}

      {totalCount <= 20 && (
        <div className="mono" style={{ marginTop: 10, fontSize: 11, color: "var(--ink-3)" }}>
          匹配 {totalCount} 条,显示前 {items.length} 条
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
  return (
    <span className={`at-tag ${getCaseListOutcomeTagClass(outcome)}`}>
      {getCaseListOutcomeLabel(outcome)}
    </span>
  );
}

// Keep outcome color and relative time helpers for potential future use.
void CASE_LIST_OUTCOME_COLOR;
void relativeCaseTime;
// OutcomeChip kept for potential table-view toggle
void OutcomeChip;
