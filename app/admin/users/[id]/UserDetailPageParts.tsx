import Link from "next/link";
import type { UserDetailKpi } from "./userDetailPageModel";
import {
  formatRunElapsed,
  formatUploadedFileSize,
  formatUserDetailTime,
  getRunStatusBadgeClass,
  getRunStatusLabel,
  hasRunIssueCounts,
} from "./userDetailPageModel";

export interface UserDetailScoreTrendItem {
  score: number | null;
  grade: string | null;
  completed_at: Date | null;
  file: { filename: string } | null;
}

export interface UserDetailRecentRun {
  id: string;
  status: string;
  started_at: Date | null;
  completed_at: Date | null;
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  file: { filename: string } | null;
}

export interface UserDetailUploadedFile {
  id: string;
  filename: string;
  size: number;
  uploaded_at: Date;
}

export function UserDetailKpiGrid({ kpis }: { kpis: readonly UserDetailKpi[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginTop: 16 }}>
      {kpis.map((kpi) => (
        <div key={kpi.k} className="at-card" style={{ padding: "18px 22px" }}>
          <div className="at-card-eyebrow">{kpi.k}</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 48, fontWeight: 400, lineHeight: 1, letterSpacing: "-0.03em", color: "var(--ink)", marginTop: 6 }}>
            {kpi.v}
            <span style={{ fontSize: 18, color: "var(--ink-3)", marginLeft: 4, fontStyle: "italic" }}>{kpi.unit}</span>
          </div>
          <div style={{ fontSize: 11.5, fontFamily: "var(--font-mono)", color: "var(--ink-3)", marginTop: 6 }}>{kpi.sub}</div>
        </div>
      ))}
    </div>
  );
}

export function UserDetailScoreTrend({ scoreTrend }: { scoreTrend: readonly UserDetailScoreTrendItem[] }) {
  if (scoreTrend.length === 0) return null;

  return (
    <div className="at-card" style={{ padding: "18px 22px", marginTop: 16 }}>
      <div className="at-card-eyebrow" style={{ marginBottom: 4 }}>近 10 次评分轨迹</div>
      <div style={{ fontSize: 11, color: "var(--ink-4)", fontFamily: "var(--font-mono)", marginBottom: 14 }}>
        从旧到新 · 每格 = 一次已完成检测（有得分）
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {scoreTrend.map((run, index) => {
          const grade = run.grade ?? "?";
          const score = run.score ?? 0;
          const chipColor =
            grade === "A" ? "var(--ok)"
            : grade === "B" ? "#3b82f6"
            : grade === "C" ? "var(--warn)"
            : "var(--high)";
          const dateStr = run.completed_at
            ? `${run.completed_at.getMonth() + 1}/${run.completed_at.getDate()}`
            : "";
          return (
            <div
              key={index}
              title={`${run.file?.filename ?? ""}\n${grade} ${score}分 · ${run.completed_at?.toLocaleDateString("zh-CN") ?? ""}`}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 3,
                cursor: "default",
              }}
            >
              <div style={{
                padding: "5px 10px",
                borderRadius: 6,
                background: chipColor,
                color: "#fff",
                fontFamily: "var(--font-mono)",
                fontSize: 13,
                fontWeight: 600,
                letterSpacing: "0.02em",
                minWidth: 52,
                textAlign: "center",
                boxShadow: "0 1px 3px rgba(0,0,0,0.15)",
              }}>
                {grade} {score}
              </div>
              <div style={{ fontSize: 9.5, color: "var(--ink-4)", fontFamily: "var(--font-mono)" }}>
                {dateStr}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function UserDetailRecentRunsTable({ recentRuns }: { recentRuns: readonly UserDetailRecentRun[] }) {
  return (
    <div>
      <div className="at-eyebrow" style={{ marginBottom: 10, marginTop: 20 }}>
        <span className="at-eyebrow-rule" />
        <span>最近 20 次检测</span>
      </div>
      <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
        <table className="at-tbl tbl">
          <thead>
            <tr>
              <th style={{ width: "16%" }}>时间</th>
              <th style={{ width: "44%" }}>文件</th>
              <th style={{ width: "12%" }}>状态</th>
              <th style={{ width: "16%" }}>高 / 中 / 低</th>
              <th style={{ width: "12%" }}>耗时</th>
            </tr>
          </thead>
          <tbody>
            {recentRuns.length === 0 && (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                  该用户还没有检测记录。
                </td>
              </tr>
            )}
            {recentRuns.map((run) => (
              <tr key={run.id} style={{ cursor: "pointer" }}>
                <td>
                  <Link href={`/admin/runlogs/${run.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                    <div className="mono-cell">{formatUserDetailTime(run.started_at)}</div>
                    <div className="muted-2 mono" style={{ fontSize: 10.5 }}>{run.id.slice(0, 8)}</div>
                  </Link>
                </td>
                <td>
                  <Link href={`/admin/runlogs/${run.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                    <div className="fname">
                      <span className="ic">DOC</span>
                      <span className="nm" title={run.file?.filename ?? ""}>
                        {run.file?.filename ?? "(文件已删除)"}
                      </span>
                    </div>
                  </Link>
                </td>
                <td>
                  <span className={`badge ${getRunStatusBadgeClass(run.status)}`}>
                    <span className="d" />
                    {getRunStatusLabel(run.status)}
                  </span>
                </td>
                <td>
                  {!hasRunIssueCounts(run) ? (
                    <span className="muted-2 mono">—</span>
                  ) : (
                    <span className="sev3">
                      <span className={`s h ${(run.high_count ?? 0) === 0 ? "zero" : ""}`}>{run.high_count ?? 0}</span>
                      <span className={`s m ${(run.mid_count ?? 0) === 0 ? "zero" : ""}`}>{run.mid_count ?? 0}</span>
                      <span className={`s l ${(run.low_count ?? 0) === 0 ? "zero" : ""}`}>{run.low_count ?? 0}</span>
                    </span>
                  )}
                </td>
                <td>
                  <span className="numcell">
                    {formatRunElapsed(run.started_at, run.completed_at)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function UserDetailUploadedFilesPanel({ files }: { files: readonly UserDetailUploadedFile[] }) {
  return (
    <div>
      <div className="at-eyebrow" style={{ marginBottom: 10, marginTop: 20 }}>
        <span className="at-eyebrow-rule" />
        <span>最近上传 ({files.length})</span>
      </div>
      <div className="at-card" style={{ padding: "12px 16px" }}>
        {files.length === 0 ? (
          <div style={{ padding: "20px 8px", textAlign: "center", color: "var(--ink-3)", fontSize: 12 }}>
            该用户尚未上传过文件。
          </div>
        ) : (
          files.map((file) => (
            <div
              key={file.id}
              className="fname"
              style={{
                padding: "8px 0",
                borderBottom: "1px solid var(--line-soft, var(--line))",
                maxWidth: "100%",
              }}
            >
              <span className="ic">DOC</span>
              <span className="nm" title={file.filename}>
                {file.filename}
                <small>
                  {formatUserDetailTime(file.uploaded_at)} · {formatUploadedFileSize(file.size)}
                </small>
              </span>
            </div>
          ))
        )}
      </div>

      <div className="muted" style={{ fontSize: 11, marginTop: 14, lineHeight: 1.6 }}>
        · 文件按上传时间倒序排列,只显示最近 10 个。<br />
        · 文件被标记删除(可恢复)后仍计入此处。
      </div>
    </div>
  );
}
