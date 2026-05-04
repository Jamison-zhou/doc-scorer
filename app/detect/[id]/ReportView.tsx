"use client";

/**
 * ReportView —— 报告页主体 (P4 Phase 4 重写,统一 design.css 风格)
 *
 * Layout:
 *   - 顶部:run-meta (项目/文件/runId/完成时间) + 操作 [下载 JSON]
 *   - Hero:H/M/L 三大数字 (count up 0→target) + 总数行
 *   - 主区:左侧 sticky 需求 nav + 右侧 .req-group + .issue 卡片堆
 *
 * 跟 admin /admin/runlogs/[id] 是同份 detection_report,语汇一致 (.req-group + .issue),
 * 区别:
 *   - 业务端有 hero 大数字 (admin 用 metrics-row 替代)
 *   - 业务端不展示 LLM trace (用户不关心)
 *   - 业务端 IssueItem 含"标误报"按钮 (admin 没有)
 */

import * as React from "react";
import type { DetectionReport, Issue, Severity } from "@/lib/domain/types";
import { IssueItem } from "./IssueItem";
import { HolisticReviewView } from "./HolisticReviewView";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";
import { useCountUp } from "./useCountUp";

interface Props {
  runId: string;
  report: DetectionReport;
  completedAt: string;
  filename: string;
  /** P5 Phase A: pipeline 解析后的 docx 全文,给"Word 批注式"文档视角用。
   *  null 时降级到原 DocumentEvidenceRow 摘抄列表(老 run 没存全文) */
  extractedText: string | null;
  /** P5 Phase A: D0 综述报告 (Layer 2),null 时综述 tab 不显示 */
  holisticReport: HolisticReviewReport | null;
}

const SEV_KEY: Record<Severity, "h" | "m" | "l"> = { high: "h", mid: "m", low: "l" };

function fmtFull(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

type ViewMode = "review" | "document";

export function ReportView({ runId, report, completedAt, filename, extractedText, holisticReport }: Props) {
  const high = useCountUp(report.meta.severity_counts.high);
  const mid = useCountUp(report.meta.severity_counts.mid);
  const low = useCountUp(report.meta.severity_counts.low);

  /* P5 Phase A 简化:业务端只保留「综述审查」单 tab,文档批注 tab 用户已确认不需要 */

  /* ---- detector filter ---- */
  const detectorList = React.useMemo(() => collectDetectors(report), [report]);
  const [activeDetectors, setActiveDetectors] = React.useState<Set<string>>(new Set());
  const filterActive = activeDetectors.size > 0;
  function passes(detector: string): boolean {
    return !filterActive || activeDetectors.has(detector);
  }
  function toggleDetector(d: string) {
    setActiveDetectors((s) => {
      const next = new Set(s);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  }

  /* ---- copy all suggestions as markdown ---- */
  const [copyState, setCopyState] = React.useState<"idle" | "copied" | "error">("idle");
  async function copyAllAsMarkdown(): Promise<void> {
    const md = generateMarkdown(report, filename, completedAt, runId, activeDetectors);
    try {
      await navigator.clipboard.writeText(md);
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("error");
      setTimeout(() => setCopyState("idle"), 2000);
    }
  }

  /* ---- scroll spy + 需求 nav ---- */
  const [activeSeq, setActiveSeq] = React.useState<number | "global" | null>(null);
  const sectionRefs = React.useRef<Map<number | "global", HTMLElement>>(new Map());

  React.useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.getAttribute("data-section-id");
          if (id === "global") setActiveSeq("global");
          else if (id) setActiveSeq(Number(id));
        }
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    sectionRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [report]);

  function setRef(id: number | "global", el: HTMLElement | null) {
    if (el) sectionRefs.current.set(id, el);
    else sectionRefs.current.delete(id);
  }

  function jumpTo(id: number | "global") {
    const el = sectionRefs.current.get(id);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top, behavior: "smooth" });
  }

  const totalIssues = report.meta.total_issues;
  const groupCount = report.requirement_groups.length;
  const llmCalls = report.meta.llm_calls;

  /* ---- 空报告 ---- */
  if (totalIssues === 0) {
    return (
      <main style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 80px" }}>
        <RunMeta runId={runId} report={report} completedAt={completedAt} filename={filename} />
        <div
          className="panel"
          style={{
            marginTop: 24,
            padding: "64px 16px",
            textAlign: "center",
            background: "var(--ok-soft)",
            borderColor: "oklch(0.85 0.05 150)",
          }}
        >
          <div style={{ fontSize: 36, color: "var(--ok)", fontWeight: 300, lineHeight: 1 }}>✓</div>
          <p style={{ marginTop: 12, fontSize: 14, color: "var(--ink)", fontWeight: 500 }}>
            本份文档没发现明显问题
          </p>
          <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            扫描了 {groupCount} 个需求 · {llmCalls} 次 LLM 调用 · {report.meta.elapsed_ms / 1000}s
          </p>
        </div>
      </main>
    );
  }

  /* ---- 渲染 ---- */
  return (
    <main style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 80px" }}>
      <RunMeta runId={runId} report={report} completedAt={completedAt} filename={filename} />

      {/* HERO 大数字 */}
      <section
        aria-labelledby="overview-heading"
        style={{
          marginTop: 24,
          paddingBottom: 24,
          borderBottom: "1px solid var(--line)",
        }}
      >
        <h2 id="overview-heading" className="sr-only">严重度概览</h2>
        <div style={{ display: "flex", gap: 48, alignItems: "baseline", flexWrap: "wrap" }}>
          <HeroNum value={high} label="高" tone="var(--high)" />
          <HeroNum value={mid} label="中" tone="oklch(0.55 0.14 80)" />
          <HeroNum value={low} label="低" tone="var(--ink-3)" />
        </div>
        <p
          className="mono"
          style={{
            marginTop: 16,
            fontSize: 12,
            color: "var(--ink-3)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <b style={{ color: "var(--ink)" }}>{totalIssues}</b> 个问题 ·{" "}
          <b style={{ color: "var(--ink)" }}>{groupCount}</b> 个需求 · 8 个 detector ·{" "}
          <b style={{ color: "var(--ink)" }}>{llmCalls}</b> 次 LLM 调用
        </p>
      </section>

      {/* P5 Phase A 简化:业务端只剩「综述审查」单 tab,直接渲染 */}
      <div style={{ marginTop: 24 }}>
        <section style={{ minWidth: 0 }}>
          {holisticReport ? (
            <HolisticReviewView report={holisticReport} />
          ) : (
            <div className="muted" style={{ fontSize: 12.5, padding: "40px 20px", textAlign: "center" }}>
              本次检测未生成综述报告(LLM 综述失败或老 run 数据缺失)。
            </div>
          )}
        </section>
      </div>
    </main>
  );
}


function SevMiniInline({ sevs }: { sevs: { high: number; mid: number; low: number } }) {
  if (sevs.high === 0 && sevs.mid === 0 && sevs.low === 0) {
    return <span className="muted-2" style={{ fontSize: 10.5 }}>—</span>;
  }
  return (
    <span className="sev-mini">
      <span className={`h ${sevs.high === 0 ? "zero" : ""}`}>H {sevs.high}</span>
      <span className={`m ${sevs.mid === 0 ? "zero" : ""}`}>M {sevs.mid}</span>
      <span className={`l ${sevs.low === 0 ? "zero" : ""}`}>L {sevs.low}</span>
    </span>
  );
}

/* ---------- helpers ---------- */
function collectDetectors(report: DetectionReport): Array<{ id: string; count: number }> {
  const m = new Map<string, number>();
  function add(issues: Issue[]) {
    issues.forEach((i) => m.set(i.detector, (m.get(i.detector) ?? 0) + 1));
  }
  add(report.global_warnings);
  report.requirement_groups.forEach((g) => add(g.issues));
  return Array.from(m, ([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
}

function activeDetectorIssueCount(report: DetectionReport, active: Set<string>): number {
  if (active.size === 0) return report.meta.total_issues;
  let n = 0;
  report.global_warnings.forEach((i) => active.has(i.detector) && n++);
  report.requirement_groups.forEach((g) => g.issues.forEach((i) => active.has(i.detector) && n++));
  return n;
}

const SEV_MD: Record<Severity, string> = { high: "HIGH", mid: "MEDIUM", low: "LOW" };

function generateMarkdown(
  report: DetectionReport,
  filename: string,
  completedAt: string,
  runId: string,
  filter: Set<string>,
): string {
  const filterActive = filter.size > 0;
  const passes = (det: string) => !filterActive || filter.has(det);

  const lines: string[] = [];
  lines.push(`# ${report.project_name || filename}`);
  lines.push("");
  lines.push(`**来源**:${filename}  `);
  lines.push(`**run id**:\`${runId}\`  `);
  lines.push(`**完成于**:${completedAt}  `);
  lines.push(`**问题总数**:${report.meta.total_issues}(高 ${report.meta.severity_counts.high} · 中 ${report.meta.severity_counts.mid} · 低 ${report.meta.severity_counts.low})`);
  if (filterActive) {
    lines.push(`**过滤**:仅包含 ${Array.from(filter).join(", ")}`);
  }
  lines.push("");

  function renderIssue(i: Issue): void {
    lines.push(`### [${SEV_MD[i.severity]}] ${i.detector}`);
    lines.push(`*scope*: \`${i.scope}\` · seq: \`${i.affected_seqs.join(", ")}\``);
    lines.push("");
    lines.push(`**问题**:${i.message}`);
    lines.push("");
    if (i.evidence) {
      lines.push("**证据**:");
      lines.push("```");
      lines.push(i.evidence);
      lines.push("```");
      lines.push("");
    }
    if (i.suggestion) {
      lines.push(`**建议**:${i.suggestion}`);
      lines.push("");
    }
  }

  const visGW = report.global_warnings.filter((i) => passes(i.detector));
  if (visGW.length > 0) {
    lines.push(`## 跨需求问题 (${visGW.length})`);
    lines.push("");
    visGW.forEach(renderIssue);
  }

  report.requirement_groups.forEach((g) => {
    const vis = g.issues.filter((i) => passes(i.detector));
    if (vis.length === 0) return;
    lines.push(`## ${g.seq}. ${g.name} (${vis.length})`);
    lines.push("");
    vis.forEach(renderIssue);
  });

  return lines.join("\n");
}

function rolledSev(issues: { severity: Severity }[]): { high: number; mid: number; low: number } {
  const c = { high: 0, mid: 0, low: 0 };
  issues.forEach((i) => c[i.severity]++);
  return c;
}

function RunMeta({
  runId,
  report,
  completedAt,
  filename,
}: {
  runId: string;
  report: DetectionReport;
  completedAt: string;
  filename: string;
}) {
  return (
    <div className="run-meta">
      <div>
        <div className="file-line">
          <div className="ic">DOC</div>
          <span>{report.project_name || filename}</span>
          <span className="badge ok" style={{ marginLeft: 8 }}>
            <span className="d" />
            completed
          </span>
        </div>
        <div className="meta-line">
          {report.project_name && report.project_name !== filename && (
            <>
              <span className="mono" style={{ fontSize: 11 }}>{filename}</span>
              <span className="sep">·</span>
            </>
          )}
          <span className="mono" style={{ fontSize: 11 }}>{runId}</span>
          <span className="sep">·</span>
          <span>完成 {fmtFull(completedAt)}</span>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <a className="btn" href={`/api/detect/${runId}/download`}>
          下载 JSON
        </a>
        <DeleteButton runId={runId} />
      </div>
    </div>
  );
}

function DeleteButton({ runId }: { runId: string }) {
  const [busy, setBusy] = React.useState(false);
  async function onDelete(): Promise<void> {
    if (!confirm("确认删除该次检测?\n你将不再看到这次记录(系统保留为 admin 排查)。")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/detect/${runId}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      window.location.href = "/history";
    } catch (e) {
      alert(e instanceof Error ? e.message : "删除失败");
      setBusy(false);
    }
  }
  return (
    <button className="btn danger" type="button" onClick={onDelete} disabled={busy}>
      {busy ? "删除中…" : "删除"}
    </button>
  );
}

function HeroNum({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
      <span
        className="mono"
        style={{
          fontSize: 64,
          fontWeight: 600,
          letterSpacing: "-0.04em",
          color: tone,
          lineHeight: 1,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </span>
      <span style={{ fontSize: 14, fontWeight: 500, color: tone }}>{label}</span>
    </div>
  );
}

function NavItem({
  active,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  label: string;
  badge?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: "100%",
        textAlign: "left",
        padding: "5px 10px",
        borderRadius: "var(--r)",
        fontSize: 12.5,
        background: active ? "var(--accent-soft)" : "transparent",
        color: active ? "var(--ink)" : "var(--ink-2)",
        fontWeight: active ? 600 : 400,
        border: 0,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        marginBottom: 1,
      }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = "var(--hover)";
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = "transparent";
      }}
    >
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      {badge && <span style={{ flexShrink: 0 }}>{badge}</span>}
    </button>
  );
}

function MiniSev({ sevs }: { sevs: { high: number; mid: number; low: number } }) {
  if (sevs.high === 0 && sevs.mid === 0 && sevs.low === 0) {
    return <span className="muted-2" style={{ fontSize: 10.5 }}>—</span>;
  }
  return (
    <span className="sev-mini">
      <span className={`h ${sevs.high === 0 ? "zero" : ""}`}>H {sevs.high}</span>
      <span className={`m ${sevs.mid === 0 ? "zero" : ""}`}>M {sevs.mid}</span>
      <span className={`l ${sevs.low === 0 ? "zero" : ""}`}>L {sevs.low}</span>
    </span>
  );
}
