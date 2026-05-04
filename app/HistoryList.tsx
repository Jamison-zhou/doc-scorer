"use client";

/**
 * HistoryList —— 业务端历史列表 (Client Component, P4 Phase 5 加软删)
 *
 * 数据流:
 *   - SSR (主页 / /history) 拉初始 runs 推 props.initial
 *   - 内部 useSWR("/api/history?limit=N") + initialData,
 *     行内删除按钮 → DELETE /api/detect/[id] → mutate 重拉
 *
 * 行点击跳 /detect/[id];删除按钮独立(stopPropagation 不冒泡)。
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
}

interface Props {
  runs: HistoryRun[];
  /** SSR 初始 runs (props.runs 同步给 SWR initialData) */
  limit?: number;
}

const STATUS_LBL: Record<Status, string> = {
  completed: "完成",
  running: "进行中",
  queued: "排队",
  failed: "失败",
};

function badgeClass(s: Status): string {
  return s === "completed" ? "ok" : s === "running" ? "run" : s === "queued" ? "queue" : "fail";
}

interface MyCasesResp {
  items: Array<{
    caseId: string;
    runId: string | null;
    title: string;
    outcome: "draft" | "standard" | "custom" | "failed";
    hasSolution: boolean;
    createdAt: string;
  }>;
}

const CASE_OUTCOME_LBL: Record<string, string> = {
  draft: "待复盘",
  standard: "标准",
  custom: "定制",
  failed: "失败",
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
  caseInfo: MyCasesResp["items"][number] | null;
}) {
  if (!caseInfo) {
    if (run.status !== "completed") {
      return <span className="muted-2" style={{ fontSize: 11 }}>—</span>;
    }
    if (run.severity && run.severity.high > 0) {
      return (
        <span className="muted-2" style={{ fontSize: 11 }} title="高严重度 issues > 0,未自动归档">
          未归档
        </span>
      );
    }
    return <span className="muted-2" style={{ fontSize: 11 }}>—</span>;
  }
  // 链接到 run 详情(售前能进),不能链接到 /admin/cases/[id](售前会被拒)
  return (
    <Link
      href={`/detect/${run.runId}`}
      style={{ textDecoration: "none", display: "inline-flex", gap: 6, alignItems: "center" }}
      onClick={(e) => e.stopPropagation()}
      title={`案例已归档 (查看检测报告)`}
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

export function HistoryList({ runs: initial, limit = 100 }: Props) {
  const { data, mutate } = useSWR<{ runs: HistoryRun[] }>(
    `/api/history?limit=${limit}`,
    swrFetcher,
    { fallbackData: { runs: initial }, revalidateOnFocus: false },
  );
  const runs = data?.runs ?? initial;

  // P5 Phase A: 拉当前用户的 case 列表 → 按 runId 索引,在行尾显示 chip
  const { data: casesData } = useSWR<MyCasesResp>(
    "/api/cases/mine?limit=200",
    swrFetcher,
    { revalidateOnFocus: false },
  );
  const caseByRunId = React.useMemo(() => {
    const m = new Map<string, MyCasesResp["items"][number]>();
    casesData?.items.forEach((c) => {
      if (c.runId) m.set(c.runId, c);
    });
    return m;
  }, [casesData]);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2200);
    return () => clearTimeout(t);
  }, [flash]);

  async function deleteRun(r: HistoryRun): Promise<void> {
    if (!confirm(`确认删除 "${r.projectName}" ?\n你将不再看到这次检测;系统保留为 admin 排查。`)) return;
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
      <div
        style={{
          padding: "48px 16px",
          textAlign: "center",
          background: "var(--panel)",
          border: "1px solid var(--line)",
          borderRadius: "var(--r-md)",
          color: "var(--ink-3)",
          fontSize: 12.5,
        }}
      >
        暂无检测历史 — 上传第一份文档开始
      </div>
    );
  }

  return (
    <div className="table-wrap" style={{ position: "relative" }}>
      <table className="tbl">
        <thead>
          <tr>
            <th style={{ width: "30%" }}>项目</th>
            <th style={{ width: "10%" }}>状态</th>
            <th style={{ width: "16%" }}>高 / 中 / 低</th>
            <th style={{ width: "8%", textAlign: "right" }}>问题数</th>
            <th style={{ width: "14%" }}>案例</th>
            <th style={{ width: "14%", textAlign: "right" }}>提交时间</th>
            <th style={{ width: "8%", textAlign: "right" }}> </th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.runId} style={{ cursor: "pointer" }}>
              <td>
                <Link
                  href={`/detect/${r.runId}`}
                  style={{
                    color: "var(--ink)",
                    textDecoration: "none",
                    fontWeight: 500,
                    display: "block",
                    maxWidth: 420,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {r.projectName}
                </Link>
              </td>
              <td>
                <span className={`badge ${badgeClass(r.status)}`}>
                  <span className="d" />
                  {STATUS_LBL[r.status]}
                </span>
              </td>
              <td>
                {r.severity ? (
                  <span className="sev3">
                    <span className={`s h ${r.severity.high === 0 ? "zero" : ""}`}>{r.severity.high}</span>
                    <span className={`s m ${r.severity.mid === 0 ? "zero" : ""}`}>{r.severity.mid}</span>
                    <span className={`s l ${r.severity.low === 0 ? "zero" : ""}`}>{r.severity.low}</span>
                  </span>
                ) : (
                  <span className="muted-2">—</span>
                )}
              </td>
              <td style={{ textAlign: "right" }}>
                <span className="numcell tnum">
                  {r.totalIssues != null ? r.totalIssues : "—"}
                </span>
              </td>
              <td>
                <CaseCell run={r} caseInfo={caseByRunId.get(r.runId) ?? null} />
              </td>
              <td
                className="mono-cell"
                style={{ textAlign: "right", fontSize: 11 }}
                title={new Date(r.uploadedAt).toLocaleString("zh-CN")}
              >
                {fmtRelative(r.uploadedAt)}
              </td>
              <td style={{ textAlign: "right" }}>
                <div className="row-acts" style={{ opacity: 1 }}>
                  <button
                    className="ic danger"
                    type="button"
                    title="删除该记录"
                    disabled={busyId === r.runId}
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteRun(r);
                    }}
                  >
                    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 7h16" />
                      <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
                      <path d="M6 7v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7" />
                      <path d="M10 11v6M14 11v6" />
                    </svg>
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
    </div>
  );
}
