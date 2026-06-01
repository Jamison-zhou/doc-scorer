import Link from "next/link";
import { RunActions } from "@/components/admin/RunActions";
import { HolisticReviewView } from "@/app/detect/[id]/HolisticReviewView";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";
import {
  formatRunlogFullTime,
  formatRunlogSize,
  getRunlogStatusBadgeMeta,
  getRunlogStatusLabel,
  getRunlogThemeCount,
} from "./runlogDetailPageModel";
import type { RunlogDetailMetric } from "./runlogDetailPageModel";

export interface RunlogDetailHeaderProps {
  run: {
    id: string;
    status: string;
    total_issues: number | null;
    started_at: Date | null;
    completed_at: Date | null;
    file: { filename: string; size: number } | null;
    user: { id: string; name: string | null; email: string | null };
  };
  canConvert: boolean;
}

export function RunlogBreadcrumb({ runId }: { runId: string }) {
  return (
    <div className="at-eyebrow" style={{ marginBottom: 10 }}>
      <span className="at-eyebrow-rule" />
      <Link href="/admin/runlogs" style={{ color: "var(--terra)", textDecoration: "none", fontFamily: "var(--font-mono)", fontSize: 11 }}>运行日志</Link>
      <span style={{ color: "var(--ink-4)" }}>/</span>
      <span className="tnum" style={{ color: "var(--ink-2)", fontFamily: "var(--font-mono)", fontSize: 11 }}>检测 {runId.slice(0, 12)}</span>
    </div>
  );
}

export function RunlogDetailHeader({ run, canConvert }: RunlogDetailHeaderProps) {
  return (
    <div className="page-head" style={{ alignItems: "flex-start" }}>
      <div className="run-meta">
        <div>
          <div className="file-line" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <div className="ic" style={{ fontFamily: "var(--font-mono)", fontSize: 9, padding: "3px 5px", background: "var(--paper-3)", borderRadius: "var(--r-sm)", color: "var(--ink-2)", border: "1px solid var(--line)" }}>DOC</div>
            <span style={{ fontFamily: "var(--font-display)", fontSize: 20, lineHeight: 1.2 }}>{run.file?.filename ?? "(文件已删除)"}</span>
            <RunlogStatusBadge status={run.status} />
          </div>
          <div className="meta-line" style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-3)", display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>
            <span>
              <Link href={`/admin/users/${run.user.id}`} style={{ color: "var(--ink-2)", textDecoration: "none" }}>
                <b style={{ color: "var(--ink)", fontWeight: 600 }}>{run.user.name}</b>
              </Link>
              {" "}· {run.user.email}
            </span>
            {run.file?.size && <span>{formatRunlogSize(run.file.size)}</span>}
            <span>开始 {formatRunlogFullTime(run.started_at)}</span>
            {run.completed_at && <span>完成 {formatRunlogFullTime(run.completed_at)}</span>}
          </div>
        </div>
      </div>
      <div className="flex gap8" style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
        <RunActions
          runId={run.id}
          totalIssues={run.total_issues ?? null}
          isCompleted={run.status === "completed"}
          canConvert={canConvert}
        />
      </div>
    </div>
  );
}

export function RunlogMetricsRow({ metrics }: { metrics: readonly RunlogDetailMetric[] }) {
  return (
    <div className="metrics-row" style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 10, marginBottom: 16 }}>
      {metrics.map((metric, index) => (
        <div className="metric at-card" key={metric.lbl} style={{ padding: "14px 16px", textAlign: "center" }}>
          <div className="lbl" style={{ fontFamily: "var(--font-mono)", fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--ink-3)", marginBottom: 6 }}>{metric.lbl}</div>
          <div className="v" style={{ fontFamily: "var(--font-display)", fontSize: 32, lineHeight: 1, color: index === 2 ? "var(--terra)" : "var(--ink)" }}>
            {metric.v}{metric.small && <small style={{ fontSize: 14, color: "var(--ink-3)", marginLeft: 2 }}>{metric.small}</small>}
          </div>
          {metric.sub && <div className="sub" style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", marginTop: 4 }}>{metric.sub}</div>}
        </div>
      ))}
    </div>
  );
}

export function RunlogErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <div className="banner warn" style={{ marginBottom: 14, background: "var(--terra-soft)", border: "1px solid oklch(0.85 0.08 35)", borderRadius: "var(--r-md)", padding: "10px 16px", display: "flex", gap: 10, alignItems: "flex-start" }}>
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, letterSpacing: "0.18em", color: "var(--terra)", fontWeight: 700, whiteSpace: "nowrap", paddingTop: 2 }}>失败原因</span>
      <span className="mono" style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--terra)" }}>{message}</span>
    </div>
  );
}

export function RunlogHolisticSection({ report }: { report: unknown }) {
  if (!report) return null;

  return (
    <details
      style={{
        marginBottom: 14,
        border: "1px solid var(--line)",
        borderRadius: "var(--r-md)",
        padding: 0,
        overflow: "hidden",
        background: "var(--panel)",
      }}
    >
      <summary
        style={{
          padding: "10px 14px",
          cursor: "pointer",
          fontSize: 12.5,
          fontWeight: 500,
          color: "var(--ink)",
          background: "var(--panel-2)",
          borderBottom: "1px solid var(--line)",
          userSelect: "none",
        }}
      >
        📝 D0 全文综述报告 ({getRunlogThemeCount(report)} 个主题) — 点击展开
      </summary>
      <div style={{ padding: "12px 16px" }}>
        <HolisticReviewView
          report={report as unknown as HolisticReviewReport}
        />
      </div>
    </details>
  );
}

function RunlogStatusBadge({ status }: { status: string }) {
  const { badgeClass, tagClass } = getRunlogStatusBadgeMeta(status);
  return (
    <span className={`badge ${badgeClass} at-tag ${tagClass}`}>
      <span className="d" />
      {getRunlogStatusLabel(status)}
    </span>
  );
}
