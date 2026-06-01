"use client";

/**
 * ReportView —— 报告页主体 · Atelier Wave 2B
 *
 * Layout:
 *   - eyebrow + at-h1 标题 (项目名 italic)
 *   - Hero 3 列:左 score dial / 中 breakdown / 右 file meta — .at-card 玻璃卡
 *   - at-deckle 分隔
 *   - 综述报告 (HolisticReviewView)
 *   - issue 卡 (at-card, 左 aside 180px tag+loc / 右 body 衬线引文 + terra-soft fix)
 *   - CTA 大号衬线 + deckle
 *   - 页脚 colophon
 */

import * as React from "react";
import type { DetectionReport, Severity } from "@/lib/domain/types";
import { HolisticReviewView } from "./HolisticReviewView";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";
import type { ScoreBreakdown } from "@/lib/domain/scoring";
import { useCountUp } from "./useCountUp";
import { Sprig } from "@/components/ui/Sprig";
import { generateReportMarkdown } from "./reportMarkdown";
import { IssueSection } from "./IssueList";
import { AdoptionBadge, DeleteButton, ProgressPanel } from "./ReportStatus";
import { BreakdownBar, ScoreDial } from "./ScoreSummary";
import { SEV_LABEL } from "./reportViewLabels";
import { allIssues, extractGradeFromHolistic, fmtFull } from "./reportViewModel";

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
  /** 新评分系统的最终分 (来自 DetectionRun.score), null 表示老 run 尚未算分 */
  runScore?: number | null;
  /** A/B/C/D, null 表示 D0 失败或老 run */
  runGrade?: string | null;
  /** 扣分溯源 (DetectionRun.score_breakdown) */
  runBreakdown?: ScoreBreakdown | null;
}

/* ================================================================
   Main export
   ================================================================ */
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
  runScore,
  runGrade,
  runBreakdown,
}: Props) {
  // D0 优先：在 hook 调用前先算出 D0 计数，供 useCountUp 使用
  const _d0ItemsEarly = holisticReport?.themes.flatMap((t) => t.items) ?? [];
  const _d0HighEarly = _d0ItemsEarly.filter((i) => i.severity === "high").length;
  const _d0MidEarly  = _d0ItemsEarly.filter((i) => i.severity === "mid").length;
  const _d0LowEarly  = _d0ItemsEarly.filter((i) => i.severity === "low").length;
  const high = useCountUp(_d0ItemsEarly.length > 0 ? _d0HighEarly : report.meta.severity_counts.high);
  const mid  = useCountUp(_d0ItemsEarly.length > 0 ? _d0MidEarly  : report.meta.severity_counts.mid);
  const low  = useCountUp(_d0ItemsEarly.length > 0 ? _d0LowEarly  : report.meta.severity_counts.low);

  const [sevFilter, setSevFilter] = React.useState<Set<Severity>>(new Set());
  const [midLowOpen, setMidLowOpen] = React.useState(false);

  const handleJumpToAnchor = React.useCallback((issueId: string) => {
    const target = document.getElementById(`issue-${issueId}`);
    if (!target) return;
    setMidLowOpen(true);
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const issues = React.useMemo(() => allIssues(report), [report]);
  const highIssues = React.useMemo(() => issues.filter((i) => i.severity === "high"), [issues]);
  const midIssues = React.useMemo(() => issues.filter((i) => i.severity === "mid"), [issues]);
  const lowIssues = React.useMemo(() => issues.filter((i) => i.severity === "low"), [issues]);

  const [copyState, setCopyState] = React.useState<"idle" | "copied" | "error">("idle");
  async function copyAllAsMarkdown(): Promise<void> {
    const md = generateReportMarkdown(report, filename, completedAt, runId);
    try {
      await navigator.clipboard.writeText(md);
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("error");
      setTimeout(() => setCopyState("idle"), 2000);
    }
  }

  // D0 issue 计数（D1 已移除后 detection_report 里没有 issue，用 holistic_report 作为主数据源）
  const d0Items = React.useMemo(
    () => holisticReport?.themes.flatMap((t) => t.items) ?? [],
    [holisticReport],
  );
  const d0High = d0Items.filter((i) => i.severity === "high").length;
  const d0Mid  = d0Items.filter((i) => i.severity === "mid").length;
  const d0Low  = d0Items.filter((i) => i.severity === "low").length;

  // 用去重后的 issue 数据(allIssues 已按 id dedup), 替代 report.meta.total_issues
  // D1 移除后 issues 为空，totalIssues 以 D0 为准
  const d1IssueCount = issues.length;
  const totalIssues = d0Items.length > 0 ? d0Items.length : d1IssueCount;
  const dedupSeverityCounts = d0Items.length > 0
    ? { high: d0High, mid: d0Mid, low: d0Low }
    : { high: highIssues.length, mid: midIssues.length, low: lowIssues.length };

  // 优先用 LLM 显式输出的 requirement_count (新 D0 prompt 的 themes 是固定 6 个值,
  // 不再有"需求 N: xxx"格式,旧的 regex 匹配会返 0)
  // fallback 1: 老数据用 regex 匹配 theme 标题里的"需求 N:" 模式
  // fallback 2: 没 holisticReport → D1 老链路的 requirement_groups
  const groupCount = holisticReport
    ? (typeof holisticReport.requirement_count === "number" && holisticReport.requirement_count >= 0
        ? holisticReport.requirement_count
        : holisticReport.themes.filter((t) => /需求\s*\d+/.test(t.title)).length)
    : report.requirement_groups.length;
  const llmCalls = report.meta.llm_calls;

  // 圆环等级跟「总评」用同一个数据源 — 从 holistic.closing 抽出 X 级,前后端两处一致
  const gradeFromHolistic = extractGradeFromHolistic(holisticReport?.closing);

  const noFilter = sevFilter.size === 0;
  const visibleHighIssues = noFilter || sevFilter.has("high") ? highIssues : [];
  const visibleMidIssues  = noFilter || sevFilter.has("mid")  ? midIssues  : [];
  const visibleLowIssues  = noFilter || sevFilter.has("low")  ? lowIssues  : [];

  const maxCount = Math.max(
    dedupSeverityCounts.high,
    dedupSeverityCounts.mid,
    dedupSeverityCounts.low,
    1,
  );

  /* ---- empty report: D0 和 D1 都没有 issue 才显示空态 ---- */
  if (totalIssues === 0) {
    return (
      <main>
        <div className="at-report-shell">
        {/* eyebrow */}
        <div className="at-eyebrow" style={{ marginBottom: 8 }}>
          <span className="at-eyebrow-rule" />
          <span>SCORECARD · 评分</span>
          <span className="mono" style={{ color: "var(--ink-3)", letterSpacing: 0, textTransform: "none", fontSize: 11 }}>
            {fmtFull(completedAt)}
          </span>
        </div>
        <h1 className="at-h1" style={{ fontSize: 40, marginBottom: 20 }}>
          <em>「{report.project_name || filename}」</em>
        </h1>
        <div className="at-deckle" style={{ margin: "24px 0" }}>
          <span className="at-deckle-ico">✦</span>
        </div>
        <div className="at-card" style={{
          padding: "64px 24px", textAlign: "center",
          background: "linear-gradient(180deg, oklch(0.96 0.04 165 / 0.4), oklch(0.94 0.04 165 / 0.3))",
        }}>
          <div style={{ fontSize: 48, lineHeight: 1, color: "var(--sage)" }}>✓</div>
          <p style={{
            fontFamily: "var(--font-display)", fontStyle: "italic",
            fontSize: 28, marginTop: 12, color: "var(--sage)",
          }}>
            本份文档没发现明显问题
          </p>
          <p className="mono" style={{ fontSize: 12, marginTop: 8, color: "var(--ink-3)" }}>
            文档含 {groupCount} 个需求 · {llmCalls} 次 AI 调用 · 耗时 {report.meta.elapsed_ms / 1000}s
          </p>
        </div>
        {/* colophon */}
        <footer style={{
          marginTop: 48, borderTop: "1px solid var(--line)", paddingTop: 24,
          display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "baseline",
          fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.18em",
          textTransform: "uppercase", color: "var(--ink-3)",
        }}>
          <span>doc-scorer · presales</span>
          <span style={{
            fontFamily: "var(--font-display)", fontStyle: "italic",
            textTransform: "none", letterSpacing: "-0.005em",
            fontSize: 14, color: "var(--terra)",
          }}>
            「教官读你的稿,不替你写完它。」
          </span>
          <span style={{ textAlign: "right" }}>{fmtFull(completedAt)}</span>
        </footer>
        </div>
      </main>
    );
  }

  return (
    <main>
      <div className="at-report-shell">

      {/* 打印专用页眉 */}
      <div
        className="print-only"
        style={{
          display: "none", marginBottom: 16, paddingBottom: 10,
          borderBottom: "1px solid #ccc", fontSize: 11, color: "#555",
          fontFamily: "var(--font-mono)",
        }}
      >
        doc-scorer · 售前文档预审报告 · {report.project_name || filename} · {fmtFull(completedAt)}
      </div>

      {/* eyebrow */}
      <div className="at-eyebrow" style={{ marginBottom: 6 }}>
        <span className="at-eyebrow-rule" />
        <span>SCORECARD · 评分</span>
        <span className="mono" style={{ color: "var(--ink-3)", letterSpacing: 0, textTransform: "none", fontSize: 11 }}>
          {fmtFull(completedAt)}
          {runVersion ? ` · 第 ${runVersion} 次提交` : ""}
        </span>
      </div>

      {/* title row */}
      <div className="at-report-title-row">
        <h1 className="at-h1" style={{ margin: 0, fontSize: 48, lineHeight: 1.1 }}>
          <em>「{report.project_name || filename}」</em>
        </h1>
        <div className="no-print" style={{ display: "flex", gap: 8, alignItems: "flex-start", flexShrink: 0, paddingTop: 6 }}>
          <button type="button" className="at-btn" onClick={copyAllAsMarkdown} style={{ fontSize: 12.5 }}>
            {copyState === "copied" ? "✓ 已复制" : copyState === "error" ? "复制失败" : "📋 复制全文"}
          </button>
        </div>
      </div>

      {/* adoption badge */}
      <AdoptionBadge adoptionRate={adoptionRate ?? null} prevTotalIssues={prevTotalIssues ?? null} />

      {/* HERO — 3 列 */}
      <section aria-labelledby="overview-heading" className="at-report-hero">
        <h2 id="overview-heading" className="sr-only">严重度概览</h2>

        {/* 左: Score dial */}
        <div className="at-card at-card-warm" style={{
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          padding: "28px 22px", position: "relative", overflow: "hidden", minHeight: 280,
        }}>
          <div style={{ position: "absolute", top: 14, left: 18 }}><Sprig size={16} /></div>
          <div className="at-card-eyebrow" style={{ alignSelf: "flex-start" }}>OVERALL · 综合评分</div>
          <ScoreDial
            score={runScore ?? null}
            grade={runGrade ?? extractGradeFromHolistic(holisticReport?.closing) ?? null}
            breakdown={runBreakdown?.breakdown ?? null}
            totalIssues={totalIssues}
            highCount={dedupSeverityCounts.high}
            midCount={dedupSeverityCounts.mid}
            lowCount={dedupSeverityCounts.low}
          />
          {runVersion && runVersion > 1 && prevTotalIssues != null && (
            <div style={{ marginTop: 8, fontSize: 12.5, color: "var(--ink-3)", textAlign: "center" }}>
              第 <span className="mono">{runVersion}</span> 版
              {(prevTotalIssues - totalIssues) > 0 && (
                <span style={{ color: "var(--sage)", marginLeft: 6 }}>
                  较上版少 {prevTotalIssues - totalIssues} 条
                </span>
              )}
            </div>
          )}
        </div>

        {/* 中: Breakdown */}
        <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="at-card-eyebrow">BREAKDOWN · 严重度</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <BreakdownBar label="需修正" value={dedupSeverityCounts.high} maxVal={maxCount} cls="high" />
            <BreakdownBar label="建议修改" value={dedupSeverityCounts.mid} maxVal={maxCount} cls="mid" />
            <BreakdownBar label="可优化" value={dedupSeverityCounts.low} maxVal={maxCount} cls="low" />
          </div>
          <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "8px 0 4px" }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, alignItems: "baseline" }}>
            <span>
              共发现{" "}
              <span style={{ fontFamily: "var(--font-display)", fontSize: 18 }}>{totalIssues}</span>
              {" "}条问题 · 文档含 {groupCount} 个需求
            </span>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>
              {llmCalls} 次 AI 调用
            </span>
          </div>
          {/* severity filter chips — 支持多选 */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
            {(["high", "mid", "low"] as Severity[]).map((sev) => {
              const count = sev === "high" ? high : sev === "mid" ? mid : low;
              const active = sevFilter.has(sev);
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSevFilter((prev) => {
                    const next = new Set(prev);
                    if (next.has(sev)) next.delete(sev); else next.add(sev);
                    return next;
                  })}
                  className={`at-tag at-tag-${sev}`}
                  style={{
                    cursor: "pointer",
                    opacity: !noFilter && !active ? 0.28 : 1,
                    boxShadow: active
                      ? "inset 0 0 0 2px rgba(0,0,0,0.45)"
                      : "none",
                    fontWeight: active ? 700 : undefined,
                    letterSpacing: active ? "-0.01em" : undefined,
                    transition: "opacity 150ms, box-shadow 150ms, font-weight 100ms",
                    border: "none",
                  }}
                  title={active ? `取消「${SEV_LABEL[sev]}」` : `添加「${SEV_LABEL[sev]}」到过滤`}
                >
                  {active ? "✓ " : ""}{SEV_LABEL[sev]} {count}
                </button>
              );
            })}
            {!noFilter && (
              <button
                type="button"
                onClick={() => setSevFilter(new Set())}
                style={{
                  fontSize: 11, color: "var(--ink-3)", background: "transparent",
                  border: "1px dashed var(--line)", borderRadius: 99,
                  padding: "3px 10px", cursor: "pointer",
                }}
              >
                清除
              </button>
            )}
          </div>
        </div>

        {/* 右: File meta */}
        <div className="at-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="at-card-eyebrow">FILE · 受审稿件</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, lineHeight: 1.35, color: "var(--ink)" }}>
            <em>{report.project_name || filename}</em>
          </div>
          <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "6px 0 4px" }} />
          {[
            ["FILE", filename],
            ["RUN ID", runId.slice(0, 14) + "…"],
            ["COMPLETED", fmtFull(completedAt)],
          ].map(([k, v]) => (
            <div key={k} style={{
              display: "grid", gridTemplateColumns: "88px 1fr", gap: 8,
              fontSize: 13, alignItems: "baseline",
            }}>
              <span className="mono" style={{ fontSize: 10, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--ink-3)" }}>{k}</span>
              <span className="mono" style={{ fontSize: 11, color: "var(--ink-2)", wordBreak: "break-all" }}>{v}</span>
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 12, flexWrap: "wrap" }}>
            <button type="button" className="at-btn" onClick={() => window.print()}>导出 PDF</button>
            <a className="at-btn" href={`/api/detect/${runId}/download`}>下载 JSON</a>
            <DeleteButton runId={runId} />
          </div>
        </div>
      </section>

      {/* deckle */}
      <div className="at-deckle">
        <span className="at-deckle-ico">✦</span>
      </div>

      {/* 综述报告 */}
      {holisticReport && (
        <div style={{ marginBottom: 32 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16 }}>
            <h2 className="at-h2"><em>综合审稿报告</em></h2>
          </div>
          <HolisticReviewView
            report={holisticReport}
            severityFilter={sevFilter}
            onJumpToAnchor={handleJumpToAnchor}
          />
        </div>
      )}

      {/* filter hint */}
      {!noFilter && (
        <p style={{ marginBottom: 12, fontSize: 12, color: "var(--ink-3)" }}>
          当前显示:
          {(["high", "mid", "low"] as Severity[])
            .filter((s) => sevFilter.has(s))
            .map((s) => `「${SEV_LABEL[s]}」`)
            .join(" + ")}
          <button
            type="button"
            onClick={() => setSevFilter(new Set())}
            style={{
              marginLeft: 8, fontSize: 11, color: "var(--terra)",
              background: "transparent", border: 0, cursor: "pointer",
              textDecoration: "underline", padding: 0,
            }}
          >
            清除过滤
          </button>
        </p>
      )}

      {/* Issue 列表 */}
      <div>
        {visibleHighIssues.length > 0 && (
          <IssueSection id="section-high" label="需修正" cls="high" issues={visibleHighIssues} runId={runId} />
        )}

        {noFilter && (midIssues.length > 0 || lowIssues.length > 0) && (
          <div style={{ marginTop: 12 }}>
            {!midLowOpen ? (
              <button
                type="button"
                onClick={() => setMidLowOpen(true)}
                className="at-card"
                style={{
                  width: "100%", padding: "14px 20px",
                  borderStyle: "dashed", fontSize: 13,
                  color: "var(--ink-2)", cursor: "pointer",
                  textAlign: "left", display: "flex", alignItems: "center", gap: 8,
                  borderRadius: "var(--r-md)",
                }}
              >
                <span style={{ flex: 1 }}>
                  另有{" "}
                  <strong style={{ color: "var(--ink)", fontFamily: "var(--font-display)", fontSize: 18 }}>
                    {midIssues.length + lowIssues.length}
                  </strong>{" "}
                  条建议
                  {midIssues.length > 0 && (
                    <span className="at-tag at-tag-mid" style={{ marginLeft: 8, verticalAlign: "middle" }}>
                      建议修改 {midIssues.length}
                    </span>
                  )}
                  {lowIssues.length > 0 && (
                    <span className="at-tag at-tag-low" style={{ marginLeft: 6, verticalAlign: "middle" }}>
                      可优化 {lowIssues.length}
                    </span>
                  )}
                  {" "}— 点击展开
                </span>
                <span style={{ fontSize: 18, color: "var(--ink-3)" }}>▾</span>
              </button>
            ) : (
              <>
                {midIssues.length > 0 && (
                  <IssueSection id="section-mid" label="建议修改" cls="mid" issues={midIssues} runId={runId} />
                )}
                {lowIssues.length > 0 && (
                  <IssueSection
                    id="section-low" label="可优化" cls="low"
                    issues={lowIssues} runId={runId}
                    style={{ marginTop: 12 }}
                  />
                )}
              </>
            )}
          </div>
        )}

        {!noFilter && visibleMidIssues.length > 0 && (
          <IssueSection id="section-mid" label="建议修改" cls="mid" issues={visibleMidIssues} runId={runId} />
        )}
        {!noFilter && visibleLowIssues.length > 0 && (
          <IssueSection id="section-low" label="可优化" cls="low" issues={visibleLowIssues} runId={runId} />
        )}
      </div>

      {/* CTA */}
      <div className="at-deckle" style={{ marginTop: 48, marginBottom: 32 }}>
        <Sprig size={22} />
      </div>
      <section style={{
        display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 48,
        padding: "32px 40px",
        background: "linear-gradient(180deg, oklch(1 0 0 / 0.6), oklch(0.96 0.04 60 / 0.5))",
        border: "1px solid var(--line)", borderRadius: "var(--r-lg)",
      }}>
        <div>
          <div className="at-eyebrow"><span className="at-eyebrow-rule" /><span>NEXT</span></div>
          <h3 style={{
            fontFamily: "var(--font-display)", fontSize: 40,
            fontWeight: 400, lineHeight: 1.1, letterSpacing: "-0.02em",
            margin: "10px 0 6px",
          }}>
            <em>把这一稿改完,</em>再交一份。
          </h3>
          <p className="mono" style={{ margin: 0, fontSize: 12.5, color: "var(--ink-3)" }}>
            .docx · 上限 10 MB · 通常 30 秒完成审阅
          </p>
        </div>
        <a
          href={`/?prev=${encodeURIComponent(runId)}`}
          className="at-btn at-btn-solid"
          style={{ padding: "14px 24px", whiteSpace: "nowrap" }}
        >
          提交新版本 <span className="at-btn-arrow">→</span>
        </a>
      </section>

      {/* ProgressPanel */}
      <ProgressPanel
        runVersion={runVersion ?? null}
        currentTotal={totalIssues}
        prevTotal={prevTotalIssues ?? null}
      />

      {/* colophon */}
      <footer style={{
        marginTop: 48, borderTop: "1px solid var(--line)", paddingTop: 24,
        display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "baseline",
        fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.18em",
        textTransform: "uppercase", color: "var(--ink-3)",
      }}>
        <span>doc-scorer · presales</span>
        <span style={{
          fontFamily: "var(--font-display)", fontStyle: "italic",
          textTransform: "none", letterSpacing: "-0.005em",
          fontSize: 14, color: "var(--terra)",
        }}>
          「教官读你的稿,不替你写完它。」
        </span>
        <span style={{ textAlign: "right" }} className="mono">{fmtFull(completedAt)}</span>
      </footer>
      </div>
    </main>
  );
}
