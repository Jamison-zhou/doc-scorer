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
import { DocumentAnnotatedView } from "./DocumentAnnotatedView";
import { useCountUp } from "./useCountUp";

interface Props {
  runId: string;
  report: DetectionReport;
  completedAt: string;
  filename: string;
  /** P5 Phase A: pipeline 解析后的 docx 全文,给"Word 批注式"文档视角用。
   *  null 时降级到原 DocumentEvidenceRow 摘抄列表(老 run 没存全文) */
  extractedText: string | null;
}

const SEV_KEY: Record<Severity, "h" | "m" | "l"> = { high: "h", mid: "m", low: "l" };

function fmtFull(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

type ViewMode = "analysis" | "document";

export function ReportView({ runId, report, completedAt, filename, extractedText }: Props) {
  const high = useCountUp(report.meta.severity_counts.high);
  const mid = useCountUp(report.meta.severity_counts.mid);
  const low = useCountUp(report.meta.severity_counts.low);

  /* ---- view mode (P5 用户痛点:Word 批注式查看) ---- */
  const [viewMode, setViewMode] = React.useState<ViewMode>("analysis");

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

      {/* View mode tab */}
      <div
        style={{
          marginTop: 18,
          display: "flex",
          alignItems: "center",
          gap: 4,
          borderBottom: "1px solid var(--line)",
          paddingBottom: 0,
        }}
      >
        <ViewTab active={viewMode === "analysis"} onClick={() => setViewMode("analysis")}>
          ⊞ 分析视角
        </ViewTab>
        <ViewTab active={viewMode === "document"} onClick={() => setViewMode("document")}>
          ▤ 文档视角
        </ViewTab>
        <span className="muted-2" style={{ fontSize: 11, marginLeft: 12 }}>
          {viewMode === "analysis"
            ? "按 detector 类别 + severity 列表"
            : "按需求章节聚合,贴近 Word 批注 — 看到原句 + 旁边的标注 + 改写建议"}
        </span>
      </div>

      {/* Toolbar: detector filter + copy markdown (两个视角都用) */}
      <div className="filter-bar" style={{ marginTop: 0, marginBottom: 0 }}>
        <span className="muted" style={{ fontSize: 11.5 }}>按 detector</span>
        <div className="chip-row">
          {detectorList.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`chip ${activeDetectors.has(d.id) ? "on" : ""}`}
              onClick={() => toggleDetector(d.id)}
              title={`${d.id}:${d.count} 个 issue`}
            >
              <span className="mono">{d.id.split("_")[0]}</span>
              <span className="n tnum">{d.count}</span>
            </button>
          ))}
          {filterActive && (
            <button
              type="button"
              className="chip"
              onClick={() => setActiveDetectors(new Set())}
              style={{ borderRadius: "var(--r)", marginLeft: 4 }}
            >
              清除
            </button>
          )}
        </div>
        <span className="spacer" />
        <button className="btn" type="button" onClick={copyAllAsMarkdown}>
          {copyState === "copied"
            ? "✓ 已复制"
            : copyState === "error"
              ? "复制失败"
              : filterActive
                ? `复制 ${activeDetectorIssueCount(report, activeDetectors)} 条建议 (Markdown)`
                : "全部复制建议 (Markdown)"}
        </button>
      </div>

      {/* 主区:两种视角 */}
      <div
        style={{
          marginTop: 24,
          display: "grid",
          gridTemplateColumns: viewMode === "document" ? "200px 1fr" : "220px 1fr",
          gap: 24,
          alignItems: "flex-start",
        }}
      >
        {/* 左 sticky 需求 nav */}
        <aside style={{ position: "sticky", top: 72, alignSelf: "flex-start" }}>
          <h3
            style={{
              fontSize: 10.5,
              fontWeight: 600,
              color: "var(--ink-3)",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              marginBottom: 8,
            }}
          >
            需求清单
          </h3>
          <nav>
            {report.global_warnings.length > 0 && (
              <NavItem
                active={activeSeq === "global"}
                label="跨需求问题"
                onClick={() => jumpTo("global")}
                badge={<MiniSev sevs={rolledSev(report.global_warnings)} />}
              />
            )}
            {report.requirement_groups.map((g) => (
              <NavItem
                key={g.seq}
                active={activeSeq === g.seq}
                label={`${g.seq}. ${g.name}`}
                onClick={() => jumpTo(g.seq)}
                badge={<MiniSev sevs={g.severity_counts} />}
              />
            ))}
          </nav>
        </aside>

        {/* 主区 */}
        <section style={{ minWidth: 0 }}>
          {viewMode === "document" ? (
            <DocumentView
              runId={runId}
              report={report}
              passes={passes}
              filterActive={filterActive}
              setRef={setRef}
              extractedText={extractedText}
            />
          ) : (
          <>
          {(() => {
            const visGW = report.global_warnings.filter((i) => passes(i.detector));
            if (visGW.length === 0) return null;
            return (
              <article
                ref={(el) => setRef("global", el)}
                data-section-id="global"
                style={{ marginBottom: 32, scrollMarginTop: 80 }}
              >
                <header style={{ marginBottom: 12 }}>
                  <h2
                    style={{
                      fontSize: 16,
                      fontWeight: 600,
                      letterSpacing: "-0.01em",
                      color: "var(--ink)",
                      margin: 0,
                    }}
                  >
                    跨需求问题
                  </h2>
                  <p className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                    影响多个需求的全局性问题(主要来自 D2 术语漂移)
                    {filterActive && ` · 显示 ${visGW.length} / ${report.global_warnings.length}`}
                  </p>
                </header>
                <div className="panel" style={{ padding: "4px 16px" }}>
                  {visGW.map((issue) => (
                    <IssueItem key={issue.id} runId={runId} issue={issue} />
                  ))}
                </div>
              </article>
            );
          })()}

          {report.requirement_groups.map((g) => {
            const visIssues = g.issues.filter((i) => passes(i.detector));
            // filter 激活时,无可见 issue 的 group 整体隐藏
            if (filterActive && visIssues.length === 0) return null;
            return (
              <article
                key={g.seq}
                ref={(el) => setRef(g.seq, el)}
                data-section-id={g.seq}
                style={{ marginBottom: 32, scrollMarginTop: 80 }}
              >
                <header
                  style={{
                    marginBottom: 12,
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <h2
                    style={{
                      fontSize: 16,
                      fontWeight: 600,
                      letterSpacing: "-0.01em",
                      color: "var(--ink)",
                      margin: 0,
                    }}
                  >
                    <span
                      className="mono"
                      style={{
                        color: "var(--ink-3)",
                        marginRight: 6,
                        fontVariantNumeric: "tabular-nums",
                        fontWeight: 500,
                      }}
                    >
                      {g.seq}.
                    </span>
                    {g.name}
                    {filterActive && g.issues.length !== visIssues.length && (
                      <span className="muted" style={{ fontSize: 11.5, fontWeight: 400, marginLeft: 8 }}>
                        ({visIssues.length} / {g.issues.length})
                      </span>
                    )}
                  </h2>
                  <MiniSev sevs={g.severity_counts} />
                </header>
                {visIssues.length === 0 ? (
                  <p className="muted" style={{ fontSize: 12, padding: "12px 4px" }}>
                    本需求未发现问题
                  </p>
                ) : (
                  <div className="panel" style={{ padding: "4px 16px" }}>
                    {visIssues.map((issue) => (
                      <IssueItem key={issue.id} runId={runId} issue={issue} />
                    ))}
                  </div>
                )}
              </article>
            );
          })}
          </>
          )}
        </section>
      </div>
    </main>
  );
}

/* ============================================================
 * ViewTab + DocumentView —— 文档视角(P5 用户痛点 #1)
 * ============================================================ */
function ViewTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: "transparent",
        border: 0,
        padding: "8px 14px",
        fontSize: 13,
        fontWeight: active ? 600 : 500,
        color: active ? "var(--ink)" : "var(--ink-3)",
        cursor: "pointer",
        borderBottom: active ? "2px solid var(--ink)" : "2px solid transparent",
        marginBottom: -1,
      }}
    >
      {children}
    </button>
  );
}

interface DocumentViewProps {
  runId: string;
  report: DetectionReport;
  passes: (det: string) => boolean;
  filterActive: boolean;
  setRef: (id: number | "global", el: HTMLElement | null) => void;
  /** P5 Phase A: docx 全文,有则用 Word 批注式渲染,无则降级到 evidence 摘抄列表 */
  extractedText: string | null;
}

const SEV_COLOR: Record<Severity, string> = {
  high: "var(--high)",
  mid: "oklch(0.55 0.14 80)",
  low: "var(--ink-mute)",
};
const SEV_BG: Record<Severity, string> = {
  high: "var(--high-soft)",
  mid: "var(--mid-soft)",
  low: "var(--low-soft)",
};

function DocumentView({ runId, report, passes, filterActive, setRef, extractedText }: DocumentViewProps) {
  // P5 Phase A: 有 extractedText → 用 Word 批注式视图(全文 + 内联高亮 + 右侧浮动批注)
  if (extractedText) {
    const allIssues = [
      ...report.global_warnings,
      ...report.requirement_groups.flatMap((g) => g.issues),
    ].filter((i) => passes(i.detector));
    return (
      <DocumentAnnotatedView
        runId={runId}
        extractedText={extractedText}
        issues={allIssues}
      />
    );
  }
  // 旧 run(没存全文) → 降级到原 evidence 摘抄列表
  const visGW = report.global_warnings.filter((i) => passes(i.detector));
  return (
    <div>
      {visGW.length > 0 && (
        <article
          ref={(el) => setRef("global", el)}
          data-section-id="global"
          style={{ marginBottom: 28, scrollMarginTop: 80 }}
        >
          <div style={{ marginBottom: 8 }}>
            <span
              className="mono"
              style={{
                fontSize: 11,
                color: "var(--ink-3)",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
              }}
            >
              跨需求 · GLOBAL
            </span>
          </div>
          <div className="panel" style={{ padding: "16px 20px" }}>
            {visGW.map((iss) => (
              <DocumentEvidenceRow key={iss.id} runId={runId} issue={iss} />
            ))}
          </div>
        </article>
      )}

      {report.requirement_groups.map((g) => {
        const visIssues = g.issues.filter((i) => passes(i.detector));
        if (filterActive && visIssues.length === 0) return null;
        return (
          <article
            key={g.seq}
            ref={(el) => setRef(g.seq, el)}
            data-section-id={g.seq}
            style={{ marginBottom: 28, scrollMarginTop: 80 }}
          >
            <header style={{ marginBottom: 8, display: "flex", alignItems: "baseline", gap: 10 }}>
              <h3
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  letterSpacing: "-0.005em",
                  color: "var(--ink)",
                  margin: 0,
                }}
              >
                <span
                  className="mono"
                  style={{
                    color: "var(--ink-3)",
                    marginRight: 8,
                    fontWeight: 500,
                  }}
                >
                  §{g.seq}
                </span>
                {g.name}
              </h3>
              <span style={{ marginLeft: "auto" }}>
                <SevMiniInline sevs={g.severity_counts} />
              </span>
            </header>

            {visIssues.length === 0 ? (
              <p
                className="muted"
                style={{
                  fontSize: 12,
                  padding: "16px 20px",
                  background: "var(--ok-soft)",
                  border: "1px solid oklch(0.85 0.05 150)",
                  borderRadius: "var(--r-md)",
                  color: "var(--ok)",
                  margin: 0,
                }}
              >
                ✓ 本章节未发现问题
              </p>
            ) : (
              <div className="panel" style={{ padding: "12px 20px" }}>
                {visIssues.map((iss) => (
                  <DocumentEvidenceRow key={iss.id} runId={runId} issue={iss} />
                ))}
              </div>
            )}
          </article>
        );
      })}

      <p className="muted-2" style={{ fontSize: 11, marginTop: 14, lineHeight: 1.6 }}>
        💡 文档视角:每条原句旁边的标注 + 改写建议;打开你的 docx,对照本页一段一段改。
      </p>
    </div>
  );
}

function DocumentEvidenceRow({ runId, issue }: { runId: string; issue: Issue }) {
  const [copied, setCopied] = React.useState(false);
  const [marked, setMarked] = React.useState(false);

  async function copySuggestion(): Promise<void> {
    if (!issue.suggestion) return;
    try {
      await navigator.clipboard.writeText(issue.suggestion);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* noop */
    }
  }

  async function markFp(): Promise<void> {
    if (marked) return;
    setMarked(true);
    try {
      await fetch(`/api/detect/${runId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueId: issue.id, isFalsePositive: true }),
      });
    } catch {
      setMarked(false);
    }
  }

  return (
    <div
      style={{
        position: "relative",
        padding: "12px 0",
        borderBottom: "1px solid var(--line)",
        opacity: marked ? 0.45 : 1,
        transition: "opacity 200ms",
      }}
    >
      {/* 原句 — 引用风格,左侧 sev 色条 */}
      <blockquote
        style={{
          margin: 0,
          padding: "10px 14px",
          borderLeft: `3px solid ${SEV_COLOR[issue.severity]}`,
          background: SEV_BG[issue.severity],
          borderRadius: "0 var(--r) var(--r) 0",
          fontSize: 13,
          lineHeight: 1.7,
          color: "var(--ink)",
          fontFamily: "var(--font-mono)",
          textDecoration: marked ? "line-through" : "none",
        }}
      >
        「{issue.evidence || "(无原文摘录)"}」
      </blockquote>

      {/* 标注 chip + message + suggestion */}
      <div style={{ marginTop: 8, display: "flex", gap: 10, alignItems: "flex-start" }}>
        <span
          style={{
            flexShrink: 0,
            fontSize: 10,
            fontFamily: "var(--font-mono)",
            fontWeight: 600,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            padding: "2px 6px",
            borderRadius: 3,
            color: SEV_COLOR[issue.severity],
            background: SEV_BG[issue.severity],
            whiteSpace: "nowrap",
            marginTop: 2,
          }}
        >
          {issue.severity === "high" ? "HIGH" : issue.severity === "mid" ? "MED" : "LOW"} · {issue.detector.split("_")[0]}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, color: "var(--ink-2)", lineHeight: 1.55 }}>
            {issue.message}
          </div>
          {issue.suggestion && (
            <div
              style={{
                marginTop: 6,
                padding: "8px 10px",
                background: "var(--accent-soft)",
                border: "1px solid var(--accent-line)",
                borderRadius: "var(--r)",
                fontSize: 12.5,
                color: "var(--ink)",
                lineHeight: 1.55,
                display: "flex",
                gap: 8,
                alignItems: "flex-start",
              }}
            >
              <span
                style={{
                  flexShrink: 0,
                  fontSize: 10,
                  fontFamily: "var(--font-mono)",
                  fontWeight: 600,
                  color: "var(--ink-3)",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  marginTop: 2,
                }}
              >
                💡 建议
              </span>
              <div style={{ flex: 1 }}>{issue.suggestion}</div>
              <button
                type="button"
                onClick={copySuggestion}
                style={{
                  flexShrink: 0,
                  background: "transparent",
                  border: 0,
                  cursor: "pointer",
                  fontSize: 11,
                  color: copied ? "var(--ok)" : "var(--ink-3)",
                  padding: "2px 6px",
                  borderRadius: 3,
                }}
                title={copied ? "已复制" : "复制建议"}
              >
                {copied ? "✓" : "复制"}
              </button>
            </div>
          )}
        </div>
        {!marked && (
          <button
            type="button"
            onClick={markFp}
            style={{
              flexShrink: 0,
              fontSize: 10.5,
              color: "var(--ink-mute)",
              background: "transparent",
              border: 0,
              padding: "2px 6px",
              cursor: "pointer",
              marginTop: 2,
            }}
            title="标为误报"
          >
            标误报
          </button>
        )}
      </div>
    </div>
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
