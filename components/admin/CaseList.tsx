"use client";

/**
 * CaseList —— /admin/cases 列表 (P5 Phase A Task 5)
 *
 * 包含:
 *   - page-head: 标题 + 4 outcome chip (all/draft/standard/custom/failed) + [+ 手动新建]
 *   - filter row: search (title/client/industry) + industry input + hasSolution toggle
 *   - 表格:title / client / industry / outcome chip / source / created / 📎 / reviewer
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
  }>;
  page: number; pageSize: number; total: number; archivedTotal: number;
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

  React.useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  // #13 筛选变化时同步 URL (replace 不入 history)
  React.useEffect(() => {
    const qs = new URLSearchParams();
    if (outcomeFilter !== "all") qs.set("outcome", outcomeFilter);
    if (searchDebounced) qs.set("q", searchDebounced);
    if (hasSolution !== "all") qs.set("hasSol", hasSolution);
    if (showArchived) qs.set("archived", "1");
    const qstr = qs.toString();
    router.replace(qstr ? `?${qstr}` : "?", { scroll: false });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcomeFilter, searchDebounced, hasSolution, showArchived]);

  // 拼 query
  const qs = new URLSearchParams();
  if (outcomeFilter !== "all") qs.set("outcome", outcomeFilter);
  if (searchDebounced) qs.set("search", searchDebounced);
  if (hasSolution !== "all") qs.set("hasSolution", hasSolution === "yes" ? "true" : "false");
  if (showArchived) qs.set("showArchived", "true");
  qs.set("pageSize", "100");

  const isInitial = outcomeFilter === "all" && !searchDebounced && hasSolution === "all" && !showArchived;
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
      }));

  const total = isInitial ? initialTotal : data?.total ?? 0;
  const archivedTotal = isInitial ? initialArchivedTotal : data?.archivedTotal ?? 0;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">项目案例库</h1>
          <p className="page-sub">
            共 <b>{counts.all}</b> 条 · 待复盘 <b>{counts.draft}</b> · 已用标准模块 <b>{counts.standard}</b>
            {" · "}大量定制 <b>{counts.custom}</b> · 失败 / 被否 <b>{counts.failed}</b>
          </p>
        </div>
        <div className="flex gap8">
          {/* 归档 toggle */}
          {(archivedTotal > 0 || showArchived) && (
            <button
              type="button"
              className={`btn ${showArchived ? "primary" : ""}`}
              onClick={() => setShowArchived((v) => !v)}
              title="显示/隐藏已归档案例"
            >
              {showArchived ? "隐藏已归档" : `显示已归档 ${archivedTotal} 条`}
            </button>
          )}
          <button
            type="button"
            className="btn primary"
            onClick={() => setCreateOpen(true)}
            title="手动新建一条案例(不通过业务端上传走自动归档)"
          >
            + 手动新建案例
          </button>
        </div>
      </div>

      {/* outcome chip 行 */}
      <div className="chip-row" style={{ marginBottom: 10 }}>
        {(["all", "draft", "standard", "custom", "failed"] as const).map((o) => (
          <button
            key={o}
            type="button"
            className={`chip ${outcomeFilter === o ? "on" : ""}`}
            onClick={() => setOutcomeFilter(o)}
          >
            {OUTCOME_LABEL[o]}
            <span className="n mono">{counts[o]}</span>
          </button>
        ))}
      </div>

      {/* search + hasSolution */}
      <div className="flex gap8" style={{ marginBottom: 12, alignItems: "center" }}>
        <input
          type="text"
          placeholder="搜索标题 / 客户 / 行业…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            flex: 1,
            height: 32,
            padding: "0 12px",
            border: "1px solid var(--line)",
            borderRadius: "var(--r)",
            background: "var(--panel)",
            fontSize: 13,
            color: "var(--ink)",
            outline: "none",
          }}
        />
        <div className="chip-row">
          {(["all", "yes", "no"] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`chip ${hasSolution === v ? "on" : ""}`}
              onClick={() => setHasSolution(v)}
              title="是否已挂方案"
            >
              {v === "all" ? "方案:全部" : v === "yes" ? "已挂方案" : "未挂方案"}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="banner danger" style={{ marginBottom: 12 }}>
          加载失败:{(error as Error).message}
        </div>
      )}

      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: "26%" }}>标题</th>
              <th style={{ width: "10%" }}>客户</th>
              <th style={{ width: "8%" }}>行业</th>
              <th style={{ width: "8%" }}>复盘状态</th>
              <th style={{ width: "7%" }}>来源</th>
              <th style={{ width: "9%" }}>创建时间</th>
              <th style={{ width: "5%", textAlign: "center" }} title="是否已挂方案">📎</th>
              <th style={{ width: "9%" }}>负责人</th>
              <th style={{ width: "9%" }}>最后访问</th>
              <th style={{ width: "9%" }}>复盘人</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={10} style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-3)" }}>
                  {isInitial ? "还没有案例 — 业务端审核通过的需求会自动归档进来,也可以点上方 [+ 手动新建案例]" : "没有匹配的结果"}
                </td>
              </tr>
            ) : (
              items.map((r) => {
                const detailHref = `/admin/cases/${r.id}`;
                const isArchived = r.archived_at != null;
                return (
                <tr
                  key={r.id}
                  style={{
                    cursor: "pointer",
                    opacity: isArchived ? 0.6 : 1,
                    background: isArchived ? "var(--panel-2)" : undefined,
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
                  <td>
                    <Link
                      href={`/admin/cases/${r.id}`}
                      onClick={(e) => e.stopPropagation()}
                      style={{ color: "var(--ink)", textDecoration: "none", fontWeight: 500 }}
                    >
                      {r.title}
                    </Link>
                    {isArchived && (
                      <span
                        className="mono"
                        style={{
                          marginLeft: 6,
                          fontSize: 10,
                          color: "oklch(0.55 0.12 55)",
                          border: "1px dashed oklch(0.75 0.12 55)",
                          borderRadius: 3,
                          padding: "0 4px",
                        }}
                      >
                        已归档
                      </span>
                    )}
                  </td>
                  <td className="muted">{r.client_name ?? <span style={{ color: "var(--ink-4)" }}>—</span>}</td>
                  <td className="muted">{r.industry_tag ?? <span style={{ color: "var(--ink-4)" }}>—</span>}</td>
                  <td>
                    <OutcomeChip outcome={r.outcome} />
                  </td>
                  <td>
                    <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>
                      {r.source === "auto" ? "自动归档" : "手动新建"}
                    </span>
                  </td>
                  <td className="mono muted-2" style={{ fontSize: 11.5 }}>
                    {r.created_at.slice(0, 10)}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    {r.has_solution ? (
                      <span style={{ color: "var(--ok)", fontSize: 13 }}>✓</span>
                    ) : (
                      <span style={{ color: "var(--ink-4)" }}>—</span>
                    )}
                  </td>
                  <td className="muted-2" style={{ fontSize: 11.5 }}>
                    {r.owner?.name ?? <span style={{ color: "var(--ink-4)" }}>—</span>}
                  </td>
                  <td className="muted-2" style={{ fontSize: 11.5 }}>
                    {r.last_accessed_at
                      ? relativeTime(r.last_accessed_at)
                      : <span style={{ color: "var(--ink-4)" }}>—</span>}
                  </td>
                  <td className="muted-2" style={{ fontSize: 11.5 }}>
                    {r.reviewer?.name ?? <span style={{ color: "var(--ink-4)" }}>—</span>}
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!isInitial && data && (
        <div className="muted-2" style={{ marginTop: 8, fontSize: 11.5 }}>
          匹配 {data.total} 条,显示前 {items.length} 条
        </div>
      )}
      {isInitial && initial.length === 20 && total > 20 && (
        <div className="muted-2" style={{ marginTop: 8, fontSize: 11.5 }}>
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
    </div>
  );
}

function OutcomeChip({ outcome }: { outcome: Outcome }) {
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        fontSize: 11,
        fontWeight: 500,
        borderRadius: "var(--r)",
        color: OUTCOME_COLOR[outcome],
        background: "transparent",
        border: `1px solid ${OUTCOME_COLOR[outcome]}`,
      }}
    >
      {OUTCOME_LABEL[outcome]}
    </span>
  );
}
