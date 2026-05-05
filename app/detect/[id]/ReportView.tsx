"use client";

/**
 * ReportView —— 报告页主体 (P4 Phase 4 重写,统一 design.css 风格)
 *
 * Layout:
 *   - 顶部:run-meta (项目/文件/runId/完成时间) + 操作 [下载 JSON]
 *   - AdoptionBadge (#C 三色教官风文案)
 *   - Hero:三个色块"需修正/建议修改/可优化" (可点击过滤)
 *   - > 30 条 issue 时:anchor 快跳导航
 *   - 主区:high issues 默认展开,mid/low 折叠 + "另有 N 条…" 展开按钮
 *   - 底部:ProgressPanel (有 prevTotalIssues 才显示)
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
  /** P5 Phase A: pipeline 解析后的 docx 全文 */
  extractedText: string | null;
  /** P5 Phase A: D0 综述报告 (Layer 2) */
  holisticReport: HolisticReviewReport | null;
  /** #C 采纳率:0-1 浮点数,null 表示首次提交无上一版可比较 */
  adoptionRate?: number | null;
  /** #C 上一版总 issue 数 */
  prevTotalIssues?: number | null;
  /** 当前 run 是同 file 的第 N 次提交 (null = 无法确定) */
  runVersion?: number | null;
}

const SEV_LABEL_DISPLAY: Record<Severity, string> = {
  high: "需修正",
  mid: "建议修改",
  low: "可优化",
};

function fmtFull(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 从 report 收集所有 issues (global + per-group) */
function allIssues(report: DetectionReport): Issue[] {
  const out: Issue[] = [...report.global_warnings];
  report.requirement_groups.forEach((g) => out.push(...g.issues));
  return out;
}

export function ReportView({
  runId,
  report,
  completedAt,
  filename,
  extractedText: _extractedText,
  holisticReport,
  adoptionRate,
  prevTotalIssues,
  runVersion,
}: Props) {
  const high = useCountUp(report.meta.severity_counts.high);
  const mid = useCountUp(report.meta.severity_counts.mid);
  const low = useCountUp(report.meta.severity_counts.low);

  /* ---- severity filter (click chip) ---- */
  const [sevFilter, setSevFilter] = React.useState<Severity | null>(null);

  function toggleSevFilter(sev: Severity) {
    setSevFilter((prev) => (prev === sev ? null : sev));
  }

  /* ---- mid/low collapsed ---- */
  const [midLowOpen, setMidLowOpen] = React.useState(false);

  /* ---- collect issues ---- */
  const issues = React.useMemo(() => allIssues(report), [report]);
  const highIssues = React.useMemo(() => issues.filter((i) => i.severity === "high"), [issues]);
  const midIssues = React.useMemo(() => issues.filter((i) => i.severity === "mid"), [issues]);
  const lowIssues = React.useMemo(() => issues.filter((i) => i.severity === "low"), [issues]);

  /* ---- copy all as markdown ---- */
  const [copyState, setCopyState] = React.useState<"idle" | "copied" | "error">("idle");
  async function copyAllAsMarkdown(): Promise<void> {
    const md = generateMarkdown(report, filename, completedAt, runId, new Set());
    try {
      await navigator.clipboard.writeText(md);
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("error");
      setTimeout(() => setCopyState("idle"), 2000);
    }
  }

  const totalIssues = report.meta.total_issues;
  const groupCount = report.requirement_groups.length;
  const llmCalls = report.meta.llm_calls;
  const showAnchorNav = totalIssues > 30;

  /* ---- filtered view ---- */
  const visibleHighIssues = sevFilter === null || sevFilter === "high" ? highIssues : [];
  const visibleMidIssues = sevFilter === null || sevFilter === "mid" ? midIssues : [];
  const visibleLowIssues = sevFilter === null || sevFilter === "low" ? lowIssues : [];

  /* ---- empty report ---- */
  if (totalIssues === 0) {
    return (
      <main style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 80px" }}>
        <RunMeta runId={runId} report={report} completedAt={completedAt} filename={filename} />
        <AdoptionBadge adoptionRate={adoptionRate ?? null} prevTotalIssues={prevTotalIssues ?? null} />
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
            扫描了 {groupCount} 个需求 · {llmCalls} 次 AI 调用 · 耗时 {report.meta.elapsed_ms / 1000}s
          </p>
        </div>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 80px" }}>
      <RunMeta runId={runId} report={report} completedAt={completedAt} filename={filename} />
      <AdoptionBadge adoptionRate={adoptionRate ?? null} prevTotalIssues={prevTotalIssues ?? null} />

      {/* HERO — 三色块 + 点击过滤 */}
      <section
        aria-labelledby="overview-heading"
        style={{ marginTop: 24, paddingBottom: 20, borderBottom: "1px solid var(--line)" }}
      >
        <h2 id="overview-heading" className="sr-only">严重度概览</h2>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <SevChip
            label="需修正"
            count={report.meta.severity_counts.high}
            countAnimated={high}
            color="var(--high)"
            bg="oklch(0.97 0.04 15)"
            border="oklch(0.88 0.10 15)"
            active={sevFilter === "high"}
            onClick={() => toggleSevFilter("high")}
          />
          <SevChip
            label="建议修改"
            count={report.meta.severity_counts.mid}
            countAnimated={mid}
            color="oklch(0.50 0.14 80)"
            bg="oklch(0.97 0.04 80)"
            border="oklch(0.88 0.08 80)"
            active={sevFilter === "mid"}
            onClick={() => toggleSevFilter("mid")}
          />
          <SevChip
            label="可优化"
            count={report.meta.severity_counts.low}
            countAnimated={low}
            color="var(--ink-2)"
            bg="oklch(0.97 0.00 0)"
            border="oklch(0.88 0.00 0)"
            active={sevFilter === "low"}
            onClick={() => toggleSevFilter("low")}
          />
        </div>
        {sevFilter && (
          <p style={{ marginTop: 10, fontSize: 12, color: "var(--ink-3)" }}>
            当前仅显示「{SEV_LABEL_DISPLAY[sevFilter]}」类问题
            <button
              type="button"
              onClick={() => setSevFilter(null)}
              style={{
                marginLeft: 8,
                fontSize: 11,
                color: "var(--ink-2)",
                background: "transparent",
                border: 0,
                cursor: "pointer",
                textDecoration: "underline",
                padding: 0,
              }}
            >
              清除过滤
            </button>
          </p>
        )}
        <p
          className="mono"
          style={{ marginTop: 12, fontSize: 12, color: "var(--ink-3)", fontVariantNumeric: "tabular-nums" }}
        >
          <b style={{ color: "var(--ink)" }}>{totalIssues}</b> 个问题 ·{" "}
          <b style={{ color: "var(--ink)" }}>{groupCount}</b> 个需求 · 8 个检测项 ·{" "}
          <b style={{ color: "var(--ink)" }}>{llmCalls}</b> 次 AI 调用
        </p>
      </section>

      {/* Anchor nav — > 30 条时才显示 */}
      {showAnchorNav && (
        <AnchorNav
          highCount={report.meta.severity_counts.high}
          midCount={report.meta.severity_counts.mid}
          lowCount={report.meta.severity_counts.low}
        />
      )}

      {/* 综述报告 */}
      <div style={{ marginTop: 24 }}>
        <section style={{ minWidth: 0 }}>
          {holisticReport ? (
            <HolisticReviewView report={holisticReport} />
          ) : (
            <div className="muted" style={{ fontSize: 12.5, padding: "40px 20px", textAlign: "center" }}>
              本次检测没有生成综述报告(AI 综述失败,或这是早期检测,未存全文)。
            </div>
          )}
        </section>
      </div>

      {/* Issue 列表 */}
      <div style={{ marginTop: 32 }}>
        {/* HIGH issues — 默认展开 */}
        {(sevFilter === null || sevFilter === "high") && visibleHighIssues.length > 0 && (
          <IssueSection
            id="section-high"
            label="需修正"
            color="var(--high)"
            issues={visibleHighIssues}
            runId={runId}
            defaultOpen
          />
        )}

        {/* MID + LOW — 默认折叠 */}
        {sevFilter === null && (midIssues.length > 0 || lowIssues.length > 0) && (
          <div style={{ marginTop: 16 }}>
            {!midLowOpen ? (
              <button
                type="button"
                onClick={() => setMidLowOpen(true)}
                style={{
                  width: "100%",
                  padding: "12px 16px",
                  background: "var(--surface-2, oklch(0.97 0 0))",
                  border: "1px dashed var(--line)",
                  borderRadius: "var(--r-md, 8px)",
                  fontSize: 13,
                  color: "var(--ink-2)",
                  cursor: "pointer",
                  textAlign: "left",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span style={{ flex: 1 }}>
                  另有{" "}
                  <strong style={{ color: "var(--ink)" }}>
                    {midIssues.length + lowIssues.length}
                  </strong>{" "}
                  条建议
                  {midIssues.length > 0 && (
                    <span style={{ color: "oklch(0.50 0.14 80)", marginLeft: 6 }}>
                      建议修改 {midIssues.length}
                    </span>
                  )}
                  {lowIssues.length > 0 && (
                    <span style={{ color: "var(--ink-3)", marginLeft: 6 }}>
                      可优化 {lowIssues.length}
                    </span>
                  )}
                  {" "}— 点击展开
                </span>
                <span style={{ fontSize: 16, color: "var(--ink-3)" }}>▾</span>
              </button>
            ) : (
              <>
                {midIssues.length > 0 && (
                  <IssueSection
                    id="section-mid"
                    label="建议修改"
                    color="oklch(0.50 0.14 80)"
                    issues={midIssues}
                    runId={runId}
                    defaultOpen
                  />
                )}
                {lowIssues.length > 0 && (
                  <IssueSection
                    id="section-low"
                    label="可优化"
                    color="var(--ink-3)"
                    issues={lowIssues}
                    runId={runId}
                    defaultOpen
                    style={{ marginTop: 16 }}
                  />
                )}
              </>
            )}
          </div>
        )}

        {/* 过滤模式下直接展示 mid/low */}
        {sevFilter === "mid" && visibleMidIssues.length > 0 && (
          <IssueSection
            id="section-mid"
            label="建议修改"
            color="oklch(0.50 0.14 80)"
            issues={visibleMidIssues}
            runId={runId}
            defaultOpen
          />
        )}
        {sevFilter === "low" && visibleLowIssues.length > 0 && (
          <IssueSection
            id="section-low"
            label="可优化"
            color="var(--ink-3)"
            issues={visibleLowIssues}
            runId={runId}
            defaultOpen
          />
        )}
      </div>

      {/* 进步陈述面板 */}
      <ProgressPanel
        runVersion={runVersion ?? null}
        currentTotal={totalIssues}
        prevTotal={prevTotalIssues ?? null}
      />
    </main>
  );
}

/* ---------- SevChip ---------- */
function SevChip({
  label,
  count,
  countAnimated,
  color,
  bg,
  border,
  active,
  onClick,
}: {
  label: string;
  count: number;
  countAnimated: number;
  color: string;
  bg: string;
  border: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={active ? "点击取消过滤" : `只看「${label}」类问题`}
      style={{
        display: "inline-flex",
        alignItems: "baseline",
        gap: 10,
        padding: "10px 20px",
        borderRadius: "var(--r-md, 8px)",
        background: active ? bg : "var(--surface, oklch(0.99 0 0))",
        border: `1.5px solid ${active ? color : border}`,
        cursor: "pointer",
        transition: "all 150ms",
        boxShadow: active ? `0 0 0 2px ${color}22` : "none",
      }}
    >
      <span
        className="mono"
        style={{
          fontSize: 52,
          fontWeight: 600,
          letterSpacing: "-0.04em",
          color,
          lineHeight: 1,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {countAnimated}
      </span>
      <span style={{ fontSize: 13, fontWeight: 500, color }}>{label}</span>
    </button>
  );
}

/* ---------- AnchorNav ---------- */
function AnchorNav({
  highCount,
  midCount,
  lowCount,
}: {
  highCount: number;
  midCount: number;
  lowCount: number;
}) {
  function scrollTo(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top, behavior: "smooth" });
  }

  return (
    <nav
      aria-label="严重度跳转"
      style={{
        marginTop: 16,
        display: "flex",
        gap: 8,
        flexWrap: "wrap",
        padding: "8px 12px",
        background: "var(--surface-2, oklch(0.97 0 0))",
        border: "1px solid var(--line)",
        borderRadius: "var(--r, 6px)",
        fontSize: 12.5,
      }}
    >
      <span style={{ color: "var(--ink-3)", alignSelf: "center" }}>快跳:</span>
      {highCount > 0 && (
        <button
          type="button"
          onClick={() => scrollTo("section-high")}
          style={anchorBtnStyle("var(--high)", "oklch(0.97 0.04 15)", "oklch(0.88 0.10 15)")}
        >
          需修正 {highCount} (跳转)
        </button>
      )}
      {midCount > 0 && (
        <button
          type="button"
          onClick={() => scrollTo("section-mid")}
          style={anchorBtnStyle("oklch(0.50 0.14 80)", "oklch(0.97 0.04 80)", "oklch(0.88 0.08 80)")}
        >
          建议修改 {midCount} (跳转)
        </button>
      )}
      {lowCount > 0 && (
        <button
          type="button"
          onClick={() => scrollTo("section-low")}
          style={anchorBtnStyle("var(--ink-2)", "oklch(0.97 0 0)", "oklch(0.88 0 0)")}
        >
          可优化 {lowCount} (跳转)
        </button>
      )}
    </nav>
  );
}

function anchorBtnStyle(
  color: string,
  bg: string,
  border: string,
): React.CSSProperties {
  return {
    padding: "3px 10px",
    borderRadius: 99,
    background: bg,
    border: `1px solid ${border}`,
    color,
    fontSize: 12,
    fontWeight: 500,
    cursor: "pointer",
  };
}

/* ---------- IssueSection ---------- */
function IssueSection({
  id,
  label,
  color,
  issues,
  runId,
  defaultOpen,
  style: extraStyle,
}: {
  id: string;
  label: string;
  color: string;
  issues: Issue[];
  runId: string;
  defaultOpen?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <div id={id} className="panel" style={{ padding: 0, overflow: "hidden", ...extraStyle }}>
      <div
        style={{
          padding: "10px 16px",
          borderBottom: "1px solid var(--line)",
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "var(--surface-2, oklch(0.97 0 0))",
        }}
      >
        <span
          style={{
            display: "inline-block",
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: color,
            flexShrink: 0,
          }}
        />
        <span style={{ fontSize: 13, fontWeight: 600, color }}>{label}</span>
        <span
          className="mono"
          style={{
            fontSize: 11,
            color: "var(--ink-3)",
            marginLeft: 2,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {issues.length} 条
        </span>
      </div>
      <div style={{ padding: "0 16px" }}>
        {issues.map((issue) => (
          <IssueItem key={issue.id} runId={runId} issue={issue} />
        ))}
      </div>
    </div>
  );
}

/* ---------- AdoptionBadge — 三色教官风 ---------- */
function AdoptionBadge({
  adoptionRate,
  prevTotalIssues,
}: {
  adoptionRate: number | null;
  prevTotalIssues: number | null;
}) {
  if (adoptionRate === null) return null;

  const pct = Math.round(adoptionRate * 100);
  const total = prevTotalIssues ?? 0;
  const resolved = Math.round(adoptionRate * total);

  let color: string;
  let bg: string;
  let border: string;
  let text: string;

  if (pct >= 80) {
    color = "var(--ok, oklch(0.42 0.14 150))";
    bg = "oklch(0.97 0.04 150)";
    border = "oklch(0.84 0.08 150)";
    text = `本次解决 ${resolved}/${total} 项 — 上次的建议你大部分采纳了`;
  } else if (pct >= 50) {
    color = "oklch(0.50 0.14 80)";
    bg = "oklch(0.97 0.04 80)";
    border = "oklch(0.86 0.08 80)";
    text = `本次解决 ${resolved}/${total} 项 — 部分建议未落实`;
  } else {
    color = "var(--high, oklch(0.50 0.20 15))";
    bg = "oklch(0.97 0.07 15)";
    border = "oklch(0.85 0.12 15)";
    const unresolved = total - resolved;
    text = `本次解决 ${resolved}/${total} 项 — 多数建议未采纳,重点检查这 ${unresolved} 条`;
  }

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        marginTop: 10,
        marginBottom: 4,
        padding: "6px 14px",
        borderRadius: 99,
        background: bg,
        border: `1px solid ${border}`,
        fontSize: 13,
        color,
        fontWeight: 500,
      }}
    >
      {text}
    </div>
  );
}

/* ---------- ProgressPanel — 进步陈述 ---------- */
function ProgressPanel({
  runVersion,
  currentTotal,
  prevTotal,
}: {
  runVersion: number | null;
  currentTotal: number;
  prevTotal: number | null;
}) {
  if (runVersion === null || runVersion <= 1 || prevTotal === null) return null;

  const diff = currentTotal - prevTotal;
  const direction = diff < 0 ? "下降" : diff > 0 ? "上升" : "持平";
  const absDiff = Math.abs(diff);

  return (
    <div
      style={{
        marginTop: 32,
        padding: "14px 18px",
        background: "var(--surface-2, oklch(0.97 0 0))",
        border: "1px solid var(--line)",
        borderRadius: "var(--r-md, 8px)",
        fontSize: 13,
        color: "var(--ink-2)",
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: "var(--ink-3)",
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          flexShrink: 0,
        }}
      >
        版本进度
      </span>
      <span>
        本文档第{" "}
        <strong style={{ color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{runVersion}</strong>{" "}
        版,较上版问题数
        {diff === 0 ? (
          <span style={{ color: "var(--ink-2)", marginLeft: 4 }}>持平</span>
        ) : (
          <span
            style={{
              marginLeft: 4,
              color: diff < 0 ? "var(--ok, oklch(0.42 0.14 150))" : "var(--high)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {diff < 0 ? "↓" : "↑"} {absDiff}({direction})
          </span>
        )}
      </span>
    </div>
  );
}

/* ---------- helpers ---------- */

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
  lines.push(
    `**问题总数**:${report.meta.total_issues}(需修正 ${report.meta.severity_counts.high} · 建议修改 ${report.meta.severity_counts.mid} · 可优化 ${report.meta.severity_counts.low})`,
  );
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
  function exportPdf(): void {
    window.print();
  }

  return (
    <>
      {/* 打印专用页眉 */}
      <div
        className="print-only"
        style={{
          display: "none",
          marginBottom: 16,
          paddingBottom: 10,
          borderBottom: "1px solid #ccc",
          fontSize: 11,
          color: "#555",
          fontFamily: "var(--font-mono, monospace)",
        }}
      >
        doc-scorer · 售前文档预审报告 · {report.project_name || filename} · 检测时间 {fmtFull(completedAt)}
      </div>

      <div className="run-meta">
        <div>
          <div className="file-line">
            <div className="ic">DOC</div>
            <span>{report.project_name || filename}</span>
            <span className="badge ok" style={{ marginLeft: 8 }}>
              <span className="d" />
              已完成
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
            <span>完成时间 {fmtFull(completedAt)}</span>
          </div>
        </div>
        <div className="no-print" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <button type="button" className="btn" onClick={exportPdf} title="导出为 PDF">
            导出 PDF
          </button>
          <a className="btn" href={`/api/detect/${runId}/download`}>
            下载报告 JSON 格式
          </a>
          <DeleteButton runId={runId} />
        </div>
      </div>
    </>
  );
}

function DeleteButton({ runId }: { runId: string }) {
  const [busy, setBusy] = React.useState(false);
  async function onDelete(): Promise<void> {
    if (!confirm("确认删除这次检测?\n你将不再看到这条记录(管理员仍能在后台排查)。")) return;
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
