"use client";

import Link from "next/link";
import {
  buildRunLogGradeTagClass,
  buildRunLogStatusBadgeMeta,
  formatRunLogDuration,
  formatRunLogTime,
  formatRunLogTokenK,
} from "./runLogsTableModel";
import type { RunLogsCounts, RunLogsRow } from "./runLogsTableTypes";

const Ico = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg
    className="icn"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);
const I = {
  detail: <Ico d='<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>' />,
};

export function RunLogsDataTable({
  rows,
  total,
  counts,
  page,
  canPrev,
  canNext,
  onPrev,
  onNext,
}: {
  rows: RunLogsRow[];
  total: number;
  counts: RunLogsCounts;
  page: number;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="at-card table-wrap" style={{ padding: 0, overflow: "hidden" }}>
      <table className="at-tbl tbl">
        <thead>
          <tr>
            <th style={{ width: "12%" }} className="sortable sorted">时间<span className="s">↓</span></th>
            <th style={{ width: "14%" }}>用户</th>
            <th style={{ width: "30%" }}>文件</th>
            <th style={{ width: "9%" }}>状态</th>
            <th style={{ width: "12%" }}>高 / 中 / 低</th>
            <th style={{ width: "8%" }}>耗时</th>
            <th style={{ width: "12%" }}>AI 调用 · tokens</th>
            <th style={{ width: "3%", textAlign: "right" }}> </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((run) => (
            <RunRowView key={run.id} run={run} />
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={8} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                没有符合筛选条件的检测记录。
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="tbl-foot">
        <span>
          共 <b className="tnum">{total}</b> 条 · 失败{" "}
          <b className="tnum" style={{ color: "var(--terra)" }}>{counts.failed}</b>
        </span>
        <span className="right">
          <button className="pg x" type="button" disabled={!canPrev} onClick={onPrev}>
            ‹
          </button>
          <button className="pg on" type="button">{page}</button>
          <button className="pg x" type="button" disabled={!canNext} onClick={onNext}>
            ›
          </button>
        </span>
      </div>
    </div>
  );
}

function RunRowView({ run }: { run: RunLogsRow }) {
  const isFailed = run.status === "failed";
  return (
    <tr className={isFailed ? "failed" : ""} style={{ cursor: "pointer" }}>
      <td>
        <div className="mono-cell">{formatRunLogTime(run.started_at)}</div>
        <div className="muted-2 mono" style={{ fontSize: 10.5 }}>{run.id.slice(0, 8)}</div>
      </td>
      <td>
        <Link href={`/admin/users/${run.user_id}`} style={{ color: "inherit" }} onClick={(e) => e.stopPropagation()}>
          <div style={{ fontSize: 12.5, color: "var(--ink)" }}>{run.user_name}</div>
          <div className="muted-2 mono" style={{ fontSize: 10.5 }}>{run.user_email}</div>
        </Link>
      </td>
      <td>
        <div className="fname">
          <span className="ic">DOC</span>
          <span className="nm" title={run.filename}>
            {run.filename}
            {isFailed && run.error_message && (
              <small style={{ color: "var(--terra)", display: "block", marginTop: 2, fontFamily: "var(--font-mono)", fontSize: 10.5 }}>{run.error_message}</small>
            )}
          </span>
        </div>
      </td>
      <td>
        <StatusBadge status={run.status} />
      </td>
      <td>
        <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
          <Sev3 h={run.high_count} m={run.mid_count} l={run.low_count} />
          {run.version_number != null && run.version_number > 1 && (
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
              v{run.version_number}
            </span>
          )}
          {run.verification_report && (
            <span className="at-tag at-tag-ok" style={{ fontSize: 10, padding: "1px 5px" }}>
              修订验证
            </span>
          )}
          {run.grade && run.score != null && (
            <span className={`at-tag ${buildRunLogGradeTagClass(run.grade)}`} style={{ fontSize: 10, padding: "1px 5px", letterSpacing: 0 }}>
              {run.grade} · {run.score}
            </span>
          )}
        </div>
      </td>
      <td>
        <span className="numcell">{formatRunLogDuration(run.started_at, run.completed_at)}</span>
      </td>
      <td>
        <span className="numcell">
          {run.llm_calls && run.llm_calls > 0 ? (
            <>
              {run.llm_calls}<span className="sub">×</span> · {formatRunLogTokenK(run.tokens_input)}
              <span className="sub">in</span> · {formatRunLogTokenK(run.tokens_output)}<span className="sub">out</span>
            </>
          ) : (
            <span className="muted-2">—</span>
          )}
        </span>
      </td>
      <td>
        <div className="row-acts">
          <Link href={`/admin/runlogs/${run.id}`} className="ic" title="查看详情" onClick={(e) => e.stopPropagation()}>
            {I.detail}
          </Link>
        </div>
      </td>
    </tr>
  );
}

function Sev3({ h, m, l }: { h: number | null; m: number | null; l: number | null }) {
  if (h == null && m == null && l == null) return <span className="muted-2 mono">—</span>;
  return (
    <span className="sev3">
      <span className={`s h ${(h ?? 0) === 0 ? "zero" : ""}`}>{h ?? 0}</span>
      <span className={`s m ${(m ?? 0) === 0 ? "zero" : ""}`}>{m ?? 0}</span>
      <span className={`s l ${(l ?? 0) === 0 ? "zero" : ""}`}>{l ?? 0}</span>
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const meta = buildRunLogStatusBadgeMeta(status);
  return (
    <span className={`badge ${meta.className} at-tag ${meta.tagClassName}`}>
      <span className="d" />
      {meta.label}
    </span>
  );
}
