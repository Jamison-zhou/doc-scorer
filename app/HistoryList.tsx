"use client";

/**
 * HistoryList —— 业务端历史列表 (Wave 2A Atelier 化)
 *
 * 数据流:
 *   - SSR (主页 / /history) 拉初始 runs 推 props.initial
 *   - 内部 useSWR("/api/history?limit=N") + initialData,
 *     行内删除按钮 → DELETE /api/detect/[id] → mutate 重拉
 *
 * 行点击跳 /detect/[id];删除按钮独立(stopPropagation 不冒泡)。
 *
 * #21 案例列表用 cursor pagination: 默认加载 20 条, "加载更多"追加。
 */

import * as React from "react";
import Link from "next/link";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";

type Status = "queued" | "running" | "completed" | "failed";

export interface HistoryRun {
  runId: string;
  projectName: string;
  status: Status;
  uploadedAt: string;
  severity?: { high: number; mid: number; low: number };
  totalIssues?: number;
  versionNumber?: number;
  mode?: "baseline" | "verification";
  adoptionRate?: number | null;
  prevRunId?: string | null;
  forceFullReview?: boolean;
  verifyStats?: { resolved: number; total: number } | null;
  score?: number | null;
  grade?: "A" | "B" | "C" | "D" | string | null;
}

interface Props {
  runs: HistoryRun[];
  /** SSR 初始 runs (props.runs 同步给 SWR initialData) */
  limit?: number;
  /** 客户端按状态筛选 (/history) */
  statusFilter?: Status;
  /** 筛选后无结果时的提示 */
  emptyFilterLabel?: string;
}

const STATUS_LBL: Record<Status, string> = {
  completed: "已完成",
  running: "进行中",
  queued: "排队中",
  failed: "失败",
};

function badgeClass(s: Status): string {
  return s === "completed" ? "ok" : s === "running" ? "run" : s === "queued" ? "queue" : "fail";
}

function atTagClass(s: Status): string {
  return s === "completed"
    ? "at-tag at-tag-ok"
    : s === "running"
      ? "at-tag at-tag-q"
      : s === "queued"
        ? "at-tag at-tag-q"
        : "at-tag at-tag-fail";
}

interface MyCasesItem {
  caseId: string;
  runId: string | null;
  title: string;
  outcome: "draft" | "standard" | "custom" | "failed";
  hasSolution: boolean;
  createdAt: string;
}

interface MyCasesResp {
  items: MyCasesItem[];
  hasMore: boolean;
  nextCursor?: string;
}

const CASE_OUTCOME_LBL: Record<string, string> = {
  draft: "待复盘",
  standard: "已用标准模块",
  custom: "大量定制",
  failed: "失败 / 被否",
};
const CASE_OUTCOME_COLOR: Record<string, string> = {
  draft: "var(--ink-3)",
  standard: "var(--ok)",
  custom: "var(--warn)",
  failed: "var(--high)",
};

function CaseCell({
  run,
  caseInfo,
}: {
  run: HistoryRun;
  caseInfo: MyCasesItem | null;
}) {
  if (!caseInfo) {
    if (run.status !== "completed") {
      return <span className="muted-2" style={{ fontSize: 11 }}>—</span>;
    }
    if (run.severity && run.severity.high > 0) {
      return (
        <span className="muted-2" style={{ fontSize: 11 }} title="还有高级别问题未修复,所以没有自动归档为案例">
          未归档
        </span>
      );
    }
    return <span className="muted-2" style={{ fontSize: 11 }}>—</span>;
  }
  // 链接到检测详情(售前能进),不能链接到管理后台案例详情(售前会被拒)
  return (
    <Link
      href={`/detect/${run.runId}`}
      style={{ textDecoration: "none", display: "inline-flex", gap: 6, alignItems: "center" }}
      onClick={(e) => e.stopPropagation()}
      title="已归档为案例(点击查看检测报告)"
    >
      <span
        style={{
          padding: "1px 6px",
          fontSize: 10.5,
          fontWeight: 500,
          borderRadius: "var(--r)",
          color: CASE_OUTCOME_COLOR[caseInfo.outcome],
          border: `1px solid ${CASE_OUTCOME_COLOR[caseInfo.outcome]}`,
        }}
      >
        {CASE_OUTCOME_LBL[caseInfo.outcome]}
      </span>
      {caseInfo.hasSolution && (
        <span title="已挂方案" style={{ color: "var(--ok)", fontSize: 11 }}>
          📎
        </span>
      )}
    </Link>
  );
}

function fmtRelative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return "刚刚";
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)} 分钟前`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)} 小时前`;
  if (ms < 30 * 86_400_000) return `${Math.floor(ms / 86_400_000)} 天前`;
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function HistoryList({ runs: initial, limit = 100, statusFilter, emptyFilterLabel }: Props) {
  const { data, mutate } = useSWR<{ runs: HistoryRun[] }>(
    `/api/history?limit=${limit}`,
    swrFetcher,
    { fallbackData: { runs: initial }, revalidateOnFocus: false },
  );
  const allRuns = data?.runs ?? initial;
  const runs = statusFilter ? allRuns.filter((r) => r.status === statusFilter) : allRuns;

  // P5 Phase A / #21: 拉当前用户的 case 列表 → 按 runId 索引,在行尾显示 chip
  // cursor pagination: 默认 20 条,"加载更多" 追加
  const CASES_LIMIT = 20;
  const [caseItems, setCaseItems] = React.useState<MyCasesItem[]>([]);
  const [casesCursor, setCasesCursor] = React.useState<string | undefined>(undefined);
  const [casesHasMore, setCasesHasMore] = React.useState(false);
  const [casesLoadingMore, setCasesLoadingMore] = React.useState(false);
  const [casesInitialized, setCasesInitialized] = React.useState(false);

  const { data: casesInitData } = useSWR<MyCasesResp>(
    `/api/cases/mine?limit=${CASES_LIMIT}`,
    swrFetcher,
    { revalidateOnFocus: false },
  );

  React.useEffect(() => {
    if (casesInitData && !casesInitialized) {
      setCaseItems(casesInitData.items);
      setCasesHasMore(casesInitData.hasMore);
      setCasesCursor(casesInitData.nextCursor);
      setCasesInitialized(true);
    }
  }, [casesInitData, casesInitialized]);

  async function loadMoreCases() {
    if (!casesCursor || casesLoadingMore) return;
    setCasesLoadingMore(true);
    try {
      const url = `/api/cases/mine?limit=${CASES_LIMIT}&cursor=${encodeURIComponent(casesCursor)}`;
      const res = await fetch(url);
      const json = (await res.json()) as MyCasesResp;
      setCaseItems((prev) => [...prev, ...json.items]);
      setCasesHasMore(json.hasMore);
      setCasesCursor(json.nextCursor);
    } finally {
      setCasesLoadingMore(false);
    }
  }

  const caseByRunId = React.useMemo(() => {
    const m = new Map<string, MyCasesItem>();
    caseItems.forEach((c) => {
      if (c.runId) m.set(c.runId, c);
    });
    return m;
  }, [caseItems]);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);
  // #7 版本对比: 第一次点"对比"记为 baseRunId,第二次点另一行跳转
  const [compareBase, setCompareBase] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2200);
    return () => clearTimeout(t);
  }, [flash]);

  async function deleteRun(r: HistoryRun): Promise<void> {
    if (!confirm(`确认删除「${r.projectName}」?\n你将不再看到这次检测;管理员仍能在后台排查。`)) return;
    setBusyId(r.runId);
    try {
      const res = await fetch(`/api/detect/${r.runId}`, { method: "DELETE" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      await mutate();
      setFlash("已删除");
    } catch (e) {
      setFlash(e instanceof Error ? e.message : "删除失败");
    } finally {
      setBusyId(null);
    }
  }

  if (runs.length === 0) {
    return (
      <div className="at-card" style={{ padding: "48px 16px", textAlign: "center" }}>
        <p
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 22,
            fontStyle: "italic",
            color: "var(--ink-3)",
            margin: "0 0 8px",
          }}
        >
          {emptyFilterLabel ?? "还没有稿子。"}
        </p>
        <p style={{ fontSize: 12.5, color: "var(--ink-4)", margin: 0 }}>
          {emptyFilterLabel ? "试试切换其他状态标签" : "上传第一份 .docx 文档开始检测"}
        </p>
      </div>
    );
  }

  return (
    <div className="table-wrap" style={{ position: "relative" }}>
      {/* #7 对比模式提示 */}
      {compareBase && (
        <div
          style={{
            padding: "8px 14px",
            marginBottom: 8,
            background: "var(--terra-soft)",
            border: "1px solid var(--accent-line)",
            borderRadius: "var(--r)",
            fontSize: 12.5,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span>已选基准版本,请点击另一行的「对比」按钮查看差异</span>
          <button
            type="button"
            className="btn sm at-btn"
            style={{ marginLeft: "auto", padding: "4px 12px", fontSize: 11 }}
            onClick={() => setCompareBase(null)}
          >
            取消
          </button>
        </div>
      )}

      <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
        <table className="at-tbl tbl">
          <thead>
            <tr>
              <th style={{ width: "28%" }}>项目</th>
              <th style={{ width: "10%" }}>状态</th>
              <th style={{ width: "14%" }}>高 / 中 / 低</th>
              <th style={{ width: "7%", textAlign: "right" }}>问题数</th>
              <th style={{ width: "13%" }}>案例</th>
              <th style={{ width: "12%", textAlign: "right" }}>提交时间</th>
              <th style={{ width: "16%", textAlign: "right" }}> </th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => {
              const isCompareBase = compareBase === r.runId;
              const canCompare = r.status === "completed";
              return (
                <tr
                  key={r.runId}
                  style={{
                    cursor: "pointer",
                    background: isCompareBase ? "var(--terra-soft)" : undefined,
                  }}
                >
                  <td>
                    <Link
                      href={`/detect/${r.runId}`}
                      style={{
                        color: "var(--ink)",
                        textDecoration: "none",
                        fontWeight: 500,
                        display: "block",
                        maxWidth: 380,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {r.projectName}
                    </Link>
                  </td>
                  <td>
                    {/* keep legacy badge class for any existing style consumers + add at-tag */}
                    <span className={`badge ${badgeClass(r.status)} ${atTagClass(r.status)}`}>
                      <span className="d" />
                      {STATUS_LBL[r.status]}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      {r.severity ? (
                        <span className="sev3 mono" style={{ fontVariantNumeric: "tabular-nums" }}>
                          <span
                            className={`s h ${r.severity.high === 0 ? "zero" : ""}`}
                            style={{ color: r.severity.high > 0 ? "var(--terra)" : undefined }}
                          >
                            {r.severity.high}
                          </span>
                          {" / "}
                          <span className={`s m ${r.severity.mid === 0 ? "zero" : ""}`}>
                            {r.severity.mid}
                          </span>
                          {" / "}
                          <span
                            className={`s l ${r.severity.low === 0 ? "zero" : ""}`}
                            style={{ color: "var(--ink-3)" }}
                          >
                            {r.severity.low}
                          </span>
                        </span>
                      ) : (
                        <span className="muted-2">—</span>
                      )}
                      {/* 版本号 chip: 仅 v2+ 显示 */}
                      {r.versionNumber != null && r.versionNumber > 1 && (
                        <span
                          className="mono"
                          style={{
                            fontSize: 10,
                            padding: "1px 5px",
                            borderRadius: 3,
                            border: "1px solid var(--line)",
                            color: "var(--ink-3)",
                            letterSpacing: 0,
                            lineHeight: 1.6,
                          }}
                        >
                          v{r.versionNumber}
                        </span>
                      )}
                      {/* 修订/重新评审 badge */}
                      {r.forceFullReview && (
                        <span
                          className="at-tag"
                          style={{
                            fontSize: 10,
                            padding: "1px 5px",
                            background: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                          title="强制 baseline 重新评审"
                        >
                          🔄 重新评审
                        </span>
                      )}
                      {r.mode === "verification" && !r.forceFullReview && (
                        r.verifyStats && r.verifyStats.total > 0 ? (
                          <span
                            className="at-tag at-tag-ok"
                            style={{ fontSize: 10, padding: "1px 5px" }}
                            title={`已解决 ${r.verifyStats.resolved}/${r.verifyStats.total} 上版问题`}
                          >
                            ↓ 解决 {r.verifyStats.resolved}/{r.verifyStats.total}
                          </span>
                        ) : (
                          <span className="at-tag at-tag-ok" style={{ fontSize: 10, padding: "1px 5px" }}>
                            修订验证
                          </span>
                        )
                      )}
                      {/* 评分 chip: grade + score */}
                      {r.grade && r.score != null && (
                        <span
                          className={`at-tag ${
                            r.grade === "A" ? "at-tag-ok"
                            : r.grade === "B" ? "at-tag-accent"
                            : r.grade === "C" ? "at-tag-mid"
                            : "at-tag-fail"
                          }`}
                          style={{ fontSize: 11, padding: "1px 6px", letterSpacing: 0 }}
                        >
                          {r.grade} · {r.score}
                        </span>
                      )}
                    </div>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <span
                      className="numcell tnum mono"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {r.totalIssues != null ? r.totalIssues : "—"}
                    </span>
                  </td>
                  <td>
                    <CaseCell run={r} caseInfo={caseByRunId.get(r.runId) ?? null} />
                  </td>
                  <td
                    className="mono-cell mono"
                    style={{ textAlign: "right", fontSize: 11 }}
                    title={new Date(r.uploadedAt).toLocaleString("zh-CN")}
                  >
                    {fmtRelative(r.uploadedAt)}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <div
                      className="row-acts"
                      style={{
                        opacity: 1,
                        display: "flex",
                        gap: 4,
                        justifyContent: "flex-end",
                        alignItems: "center",
                      }}
                    >
                      {/* #7 对比按钮 */}
                      {canCompare && (
                        isCompareBase ? (
                          <button
                            className="btn sm at-btn"
                            type="button"
                            title="取消选为对比基准"
                            style={{
                              fontSize: 11,
                              padding: "2px 7px",
                              color: "var(--terra)",
                              background: "var(--terra-soft)",
                              border: "1px solid oklch(0.85 0.08 35)",
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setCompareBase(null);
                            }}
                          >
                            已选基准 ✕
                          </button>
                        ) : compareBase ? (
                          <Link
                            href={`/detect/${r.runId}?compareWith=${compareBase}`}
                            className="btn sm at-btn"
                            style={{ fontSize: 11, padding: "2px 7px" }}
                            title="与已选基准对比"
                            onClick={(e) => e.stopPropagation()}
                          >
                            对比
                          </Link>
                        ) : (
                          <button
                            className="btn sm at-btn"
                            type="button"
                            title="选为对比基准,再点另一行查看差异"
                            style={{ fontSize: 11, padding: "2px 7px" }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setCompareBase(r.runId);
                            }}
                          >
                            选为基准
                          </button>
                        )
                      )}
                      <button
                        className="ic danger"
                        type="button"
                        title="删除这条检测记录"
                        disabled={busyId === r.runId}
                        onClick={(e) => {
                          e.stopPropagation();
                          void deleteRun(r);
                        }}
                      >
                        <svg
                          width={12}
                          height={12}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M4 7h16" />
                          <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
                          <path d="M6 7v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7" />
                          <path d="M10 11v6M14 11v6" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {flash && (
        <div
          style={{
            position: "absolute",
            bottom: 12,
            right: 12,
            background: "var(--ink)",
            color: "oklch(1 0 0)",
            fontSize: 12,
            padding: "6px 12px",
            borderRadius: "var(--r)",
            boxShadow: "var(--shadow-pop)",
          }}
        >
          {flash}
        </div>
      )}

      {/* #21 加载更多 / 全部加载完 — 注意此 footer 对应"案例归档"区, 不是上面的检测列表 */}
      {casesInitialized && (
        <div style={{ marginTop: 16, textAlign: "center" }}>
          {casesHasMore ? (
            <button
              type="button"
              className="at-btn btn"
              disabled={casesLoadingMore}
              onClick={() => void loadMoreCases()}
              style={{ fontSize: 12.5, padding: "8px 24px" }}
            >
              {casesLoadingMore ? "加载中…" : "加载更多"}
            </button>
          ) : (
            <span
              className="mono"
              style={{ fontSize: 12, color: "var(--ink-4)" }}
            >
              {caseItems.length === 0
                ? "暂无归档案例"
                : `已加载全部 · 共 ${caseItems.length} 个归档案例`}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
