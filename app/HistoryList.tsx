/**
 * HistoryList —— 首页"最近检测"列表 (P4 Phase 4 重写, server component)
 *
 * 用 design.css 的 .table-wrap + .tbl + .badge + .sev3 三件套,
 * 跟 admin /admin/runlogs 完全一致语汇。
 *
 * 行为不变:点击行跳 /detect/[id]。
 */

import Link from "next/link";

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

const STATUS_LBL: Record<Status, string> = {
  completed: "完成",
  running: "进行中",
  queued: "排队",
  failed: "失败",
};

function badgeClass(s: Status): string {
  return s === "completed" ? "ok" : s === "running" ? "run" : s === "queued" ? "queue" : "fail";
}

export function HistoryList({ runs }: Props) {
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
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th style={{ width: "40%" }}>项目</th>
            <th style={{ width: "12%" }}>状态</th>
            <th style={{ width: "20%" }}>高 / 中 / 低</th>
            <th style={{ width: "12%", textAlign: "right" }}>问题数</th>
            <th style={{ width: "16%", textAlign: "right" }}>提交时间</th>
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
              <td
                className="mono-cell"
                style={{ textAlign: "right", fontSize: 11 }}
                title={new Date(r.uploadedAt).toLocaleString("zh-CN")}
              >
                {fmtRelative(r.uploadedAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
