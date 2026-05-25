"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HistoryList, type HistoryRun } from "@/app/HistoryList";

type Status = HistoryRun["status"];
type StatusFilter = "all" | Status;

const VALID_STATUS = new Set<string>(["completed", "running", "queued", "failed"]);

function parseStatus(raw: string | null): StatusFilter {
  if (raw && VALID_STATUS.has(raw)) return raw as Status;
  return "all";
}

interface Props {
  runs: HistoryRun[];
  atCap: boolean;
}

function chipStyle(active: boolean): React.CSSProperties {
  return {
    padding: "6px 12px",
    fontSize: 12,
    borderRadius: 6,
    background: active ? "var(--terra-soft)" : "var(--paper-2)",
    border: active ? "1px solid oklch(0.85 0.08 35)" : "1px solid var(--line)",
    color: active ? "var(--terra)" : "var(--ink-3)",
    cursor: "pointer",
    fontFamily: "var(--font-mono)",
  };
}

export function HistoryArchivePanel({ runs, atCap }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const statusFilter = parseStatus(searchParams.get("status"));

  const counts = React.useMemo(
    () =>
      runs.reduce(
        (c, r) => {
          c[r.status] = (c[r.status] ?? 0) + 1;
          return c;
        },
        {} as Record<string, number>,
      ),
    [runs],
  );

  function setStatusFilter(next: StatusFilter) {
    const qs = new URLSearchParams(searchParams.toString());
    if (next === "all") qs.delete("status");
    else qs.set("status", next);
    const qstr = qs.toString();
    router.replace(qstr ? `/history?${qstr}` : "/history", { scroll: false });
  }

  const filteredCount =
    statusFilter === "all" ? runs.length : (counts[statusFilter] ?? 0);

  return (
    <>
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          marginBottom: 22,
          flexWrap: "wrap",
        }}
      >
        <button type="button" className="mono" style={chipStyle(statusFilter === "all")} onClick={() => setStatusFilter("all")}>
          全部 {runs.length}
        </button>
        {(counts.completed ?? 0) > 0 && (
          <button type="button" className="mono" style={chipStyle(statusFilter === "completed")} onClick={() => setStatusFilter("completed")}>
            已完成 {counts.completed}
          </button>
        )}
        {(counts.running ?? 0) > 0 && (
          <button type="button" className="mono" style={chipStyle(statusFilter === "running")} onClick={() => setStatusFilter("running")}>
            进行中 {counts.running}
          </button>
        )}
        {(counts.queued ?? 0) > 0 && (
          <button type="button" className="mono" style={chipStyle(statusFilter === "queued")} onClick={() => setStatusFilter("queued")}>
            排队中 {counts.queued}
          </button>
        )}
        {(counts.failed ?? 0) > 0 && (
          <button type="button" className="mono" style={chipStyle(statusFilter === "failed")} onClick={() => setStatusFilter("failed")}>
            失败 {counts.failed}
          </button>
        )}
        {statusFilter !== "all" && (
          <span style={{ fontSize: 11.5, color: "var(--ink-4)" }}>
            显示 {filteredCount} 条
          </span>
        )}
        <div style={{ flex: 1 }} />
        <Link href="/" className="at-btn at-btn-solid" style={{ fontSize: 12.5 }}>
          + 新建检测 <span className="at-btn-arrow">→</span>
        </Link>
      </div>

      <div style={{ marginBottom: 16 }}>
        <div className="mono" style={{ fontSize: 11.5, marginBottom: 6, color: "var(--ink-3)" }}>
          <Link href="/" style={{ color: "var(--ink-3)" }}>主页</Link>
          <span style={{ margin: "0 6px", color: "var(--ink-4)" }}>/</span>
          <span style={{ color: "var(--ink-2)" }}>我的历史</span>
        </div>
        {atCap && (
          <p style={{ fontSize: 11.5, color: "var(--ink-4)", margin: 0, lineHeight: 1.55 }}>
            当前仅展示最近 100 条记录；更早的检测仍保存在系统中，如需查询请联系管理员。
            {" "}
            <Link href="/help#history" style={{ color: "var(--terra)", textDecoration: "none" }}>
              查看帮助说明 →
            </Link>
          </p>
        )}
      </div>

      <HistoryList
        runs={runs}
        statusFilter={statusFilter === "all" ? undefined : statusFilter}
        emptyFilterLabel={
          statusFilter !== "all"
            ? `没有「${{ completed: "已完成", running: "进行中", queued: "排队中", failed: "失败" }[statusFilter]}」状态的记录`
            : undefined
        }
      />
    </>
  );
}
