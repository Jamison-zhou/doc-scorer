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
import type { DetectionReport, Issue, Severity } from "@/lib/domain/types";
import { HolisticReviewView } from "./HolisticReviewView";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";
import type { ScoreBreakdown } from "@/lib/domain/scoring";
import { useCountUp } from "./useCountUp";
import { Sprig } from "@/components/ui/Sprig";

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

const SEV_LABEL: Record<Severity, string> = {
  high: "需修正",
  mid: "建议修改",
  low: "可优化",
};

function fmtFull(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function allIssues(report: DetectionReport): Issue[] {
  // 按 issue.id 去重 — LLM 可能把同一条 issue 既塞进 global_warnings 又塞进 group.issues
  const seen = new Map<string, Issue>();
  const push = (i: Issue) => { if (!seen.has(i.id)) seen.set(i.id, i); };
  report.global_warnings.forEach(push);
  report.requirement_groups.forEach((g) => g.issues.forEach(push));
  return Array.from(seen.values());
}

/** 从 holisticReport.closing 抽取「评级 X 级」中的 X (A/B/C/D),null 表示没法 parse */
function extractGradeFromHolistic(closing: string | undefined | null): string | null {
  if (!closing) return null;
  const m = closing.match(/评级\s*([A-D][+−\-]?)\s*级/);
  return m ? m[1] : null;
}

/** Detector ID → 友好中文名(给 IssueCard aside 用) */
const DETECTOR_LABEL: Record<string, string> = {
  D0_holistic_review: "全文复核",
  D1_numeric_consistency: "数值一致性",
  D2_pronoun_anchoring: "代词指代",
  D3_unit_dimension: "量纲单位",
  D4_term_consistency: "术语一致性",
  D5_acronym_definition: "缩写定义",
  D6_internal_link: "内部链接",
  D7_structure_integrity: "结构完整性",
  D8_quantifier: "量词使用",
};
function detectorLabel(id: string): string {
  return DETECTOR_LABEL[id] ?? id.replace(/^D\d+_/, "").replace(/_/g, " ");
}

/* ---- Score dial SVG ---- */
function ScoreDial({
  score,
  grade,
  breakdown,
  totalIssues,
  highCount,
  midCount,
  lowCount,
}: {
  /** 0-100 显示在圆环中央; null = 老 run 无新评分 */
  score: number | null;
  /** "A"|"B"|"C"|"D"|null (null = D0 失败 or 老 run) */
  grade: string | null;
  /** 扣分溯源, 决定下方扣分溯源行 */
  breakdown: ScoreBreakdown["breakdown"] | null;
  totalIssues: number;
  highCount: number;
  midCount: number;
  lowCount: number;
}) {
  // 圆环填充率
  // 新 run: fill% = score/100
  // 老 run (score=null): 退回旧 penalty 公式
  const fillPct = score !== null
    ? score
    : Math.max(0, Math.min(100, 100 - (highCount * 8 + midCount * 3 + lowCount * 1)));

  const R = 84;
  const C = 2 * Math.PI * R;
  const dash = (fillPct / 100) * C;

  // 圆环颜色按 grade
  // grade===null 时 (D0 失败 / 老 run): 用旧渐变
  const arcColor: string = (() => {
    if (grade === "A") return "oklch(0.55 0.12 175)";
    if (grade === "B") return "url(#at-dial-grad-b)";
    if (grade === "C") return "var(--terra)";
    if (grade === "D") return "oklch(0.42 0.18 30)";
    return "url(#at-dial-grad)"; // fallback (null)
  })();

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
      {/* 圆环 */}
      <div style={{ position: "relative", width: 200, height: 200 }}>
        <svg viewBox="0 0 200 200" width={200} height={200}>
          <defs>
            {/* fallback gradient (旧 run / grade=null) */}
            <linearGradient id="at-dial-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="oklch(0.65 0.16 35)" />
              <stop offset="100%" stopColor="oklch(0.50 0.18 25)" />
            </linearGradient>
            {/* B 级: sage → terra 渐变 */}
            <linearGradient id="at-dial-grad-b" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="oklch(0.55 0.12 175)" />
              <stop offset="100%" stopColor="oklch(0.55 0.16 35)" />
            </linearGradient>
            <filter id="at-dial-glow">
              <feGaussianBlur stdDeviation="3" />
            </filter>
          </defs>
          <circle cx="100" cy="100" r={R} fill="none" stroke="oklch(0.92 0.012 75)" strokeWidth="12" />
          <circle
            cx="100" cy="100" r={R}
            fill="none"
            stroke={arcColor}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${C}`}
            transform="rotate(-90 100 100)"
            filter="url(#at-dial-glow)"
          />
        </svg>
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          fontFamily: "var(--font-display)",
        }}>
          {score !== null ? (
            <>
              {/* 新 run: 显示 finalScore */}
              <div style={{
                fontSize: 66, lineHeight: 1, fontWeight: 400, letterSpacing: "-0.04em",
                fontVariantNumeric: "tabular-nums", color: "var(--ink)",
              }}>{score}</div>
              <div style={{
                fontSize: 13, color: "var(--ink-3)", marginTop: 2,
                fontFamily: "var(--font-sans)", fontStyle: "normal", letterSpacing: "0.04em",
              }}>/100</div>
              {grade !== null && (
                <div style={{
                  fontSize: 22, fontStyle: "italic", color:
                    grade === "A" ? "oklch(0.55 0.12 175)"
                    : grade === "B" ? "oklch(0.55 0.14 60)"
                    : grade === "D" ? "oklch(0.42 0.18 30)"
                    : "var(--terra)",
                  marginTop: 4, lineHeight: 1,
                }}>{grade} 级</div>
              )}
            </>
          ) : (
            <>
              {/* 老 run fallback: 显示 issue 总数 */}
              <div style={{
                fontSize: 72, lineHeight: 1, fontWeight: 400, letterSpacing: "-0.04em",
                fontVariantNumeric: "tabular-nums", color: "var(--ink)",
              }}>{totalIssues}</div>
              <div style={{
                fontSize: 13, color: "var(--ink-3)", marginTop: 4,
                fontFamily: "var(--font-sans)", fontStyle: "normal", letterSpacing: "0.04em",
              }}>项问题</div>
              {grade !== null && (
                <div style={{
                  fontSize: 22, fontStyle: "italic", color: "var(--terra)",
                  marginTop: 6, lineHeight: 1,
                }}>{grade} 级</div>
              )}
            </>
          )}
        </div>
      </div>

      {/* D0 失败 banner: grade===null 且 score 不为 null 时显示 */}
      {score !== null && grade === null && (
        <div style={{
          marginTop: 8, fontSize: 11.5, color: "var(--terra)",
          background: "var(--terra-soft)",
          border: "1px solid oklch(0.86 0.06 30)",
          borderRadius: "var(--r-md)", padding: "5px 10px",
          textAlign: "center",
        }}>
          综述模型未生成报告,仅显示数值检测结果
        </div>
      )}

      {/* 扣分溯源行 — BreakdownBar 下方 (breakdown 存在时, grade!==null 时才显示) */}
      {breakdown && grade !== null && (
        <>
          <div style={{
            marginTop: 14, fontFamily: "var(--font-mono)", fontSize: 11.5,
            color: "var(--ink-3)", letterSpacing: "0.02em", textAlign: "center",
          }}>
            质量 {breakdown.quality} − 完整度 {breakdown.completenessPenalty}{" "}
            {breakdown.adjust >= 0 ? "+" : "−"} LLM {Math.abs(breakdown.adjust)}
          </div>
          <div style={{
            marginTop: 4, fontFamily: "var(--font-mono)", fontSize: 11,
            color: "var(--ink-3)", letterSpacing: "0.02em", textAlign: "center", opacity: 0.7,
          }}>
            每需求加权缺陷 {breakdown.WDD}
            {breakdown.densityDisabled && " · 未识别需求分组"}
          </div>
        </>
      )}
    </div>
  );
}

/* ---- Breakdown bar ---- */
function BreakdownBar({
  label, value, maxVal, cls,
}: {
  label: string;
  value: number;
  maxVal: number;
  cls: "high" | "mid" | "low";
}) {
  const pct = maxVal > 0 ? Math.round((value / maxVal) * 100) : 0;
  const bg =
    cls === "high" ? "linear-gradient(90deg, var(--terra), oklch(0.62 0.14 38))"
    : cls === "mid" ? "linear-gradient(90deg, oklch(0.72 0.14 80), oklch(0.78 0.12 70))"
    : "linear-gradient(90deg, var(--sage), oklch(0.58 0.07 175))";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "64px 1fr 44px", gap: 12, alignItems: "center" }}>
      <span style={{ fontSize: 13, color: "var(--ink-2)", fontWeight: 500 }}>{label}</span>
      <span style={{
        height: 10, borderRadius: 99,
        background: "oklch(0.93 0.01 280)",
        overflow: "hidden",
        boxShadow: "inset 0 1px 2px oklch(0.20 0.04 280 / 0.06)",
      }}>
        <span style={{
          display: "block", height: "100%", borderRadius: 99,
          width: `${pct}%`,
          background: bg,
          transition: "width 600ms cubic-bezier(0.4,0,0.2,1)",
        }} />
      </span>
      <span style={{
        textAlign: "right", fontFamily: "var(--font-display)", fontSize: 20,
        fontVariantNumeric: "tabular-nums", color: "var(--ink)",
      }}>{value}</span>
    </div>
  );
}

/* ---- IssueCard (Atelier 2-col layout) ---- */
function IssueCard({ runId, issue }: { runId: string; issue: Issue }) {
  const [marked, setMarked] = React.useState(false);
  const [marking, setMarking] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [flash, setFlash] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2000);
    return () => clearTimeout(t);
  }, [flash]);

  async function copySuggestion(): Promise<void> {
    if (!issue.suggestion) return;
    try {
      await navigator.clipboard.writeText(issue.suggestion);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      setFlash("复制失败,请手动选择");
    }
  }

  async function markFalsePositive(): Promise<void> {
    if (marked || marking) return;
    setMarking(true);
    setMarked(true);
    try {
      const res = await fetch(`/api/detect/${runId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueId: issue.id, isFalsePositive: true }),
      });
      if (!res.ok) {
        setMarked(false);
        setFlash("标记失败,请重试");
        return;
      }
      setFlash("已标为误报 · 管理员会复盘");
    } catch {
      setMarked(false);
      setFlash("网络异常,请重试");
    } finally {
      setMarking(false);
    }
  }

  return (
    <article
      className="at-card"
      style={{
        display: "grid",
        gridTemplateColumns: "180px 1fr",
        gap: 24, padding: "20px 24px",
        alignItems: "start",
        opacity: marked ? 0.5 : 1,
        transition: "opacity 200ms",
      }}
    >
      {/* left aside */}
      <aside style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 2 }}>
        <span className={`at-tag at-tag-${issue.severity === "high" ? "high" : issue.severity === "mid" ? "mid" : "low"}`}>
          {SEV_LABEL[issue.severity]}
        </span>
        <span style={{ fontSize: 12, color: "var(--ink-3)", lineHeight: 1.5, fontFamily: "var(--font-sans)" }}>
          <span title={issue.detector}>{detectorLabel(issue.detector)}</span>
          {issue.affected_seqs.length > 0 && (
            <>
              <br />
              <span className="mono" style={{ fontSize: 11 }}>
                {issue.scope === "cross" ? "跨章节 " : "§"}{issue.affected_seqs.join(", ")}
              </span>
            </>
          )}
        </span>
      </aside>

      {/* right body */}
      <div>
        {/* evidence 引文 — 衬线斜体 */}
        {issue.evidence && (
          <p style={{
            fontFamily: "var(--font-display)", fontSize: 18, lineHeight: 1.5,
            margin: "0 0 10px",
            borderLeft: "3px solid var(--ink)", paddingLeft: 14,
            color: "var(--ink)", fontStyle: "italic",
          }}>
            「{issue.evidence.slice(0, 120)}{issue.evidence.length > 120 ? "…" : ""}」
          </p>
        )}

        {/* message */}
        <p style={{
          fontSize: 14, lineHeight: 1.65, color: "var(--ink-2)",
          margin: "0 0 12px", maxWidth: 700,
          textDecoration: marked ? "line-through" : "none",
        }}>
          {issue.message}
        </p>

        {/* suggestion — terra-soft 软框 */}
        {issue.suggestion && (
          <div style={{
            display: "flex", gap: 12, alignItems: "baseline",
            background: "var(--terra-soft)",
            border: "1px solid oklch(0.86 0.06 30)",
            borderRadius: "var(--r-md)", padding: "10px 14px",
            fontSize: 13.5, lineHeight: 1.65, marginBottom: 10,
          }}>
            <span style={{
              fontFamily: "var(--font-mono)", fontSize: 10,
              letterSpacing: "0.22em", color: "var(--terra)", fontWeight: 700,
              whiteSpace: "nowrap", textTransform: "uppercase",
            }}>改写建议</span>
            <span style={{ flex: 1, color: "var(--ink)" }}>{issue.suggestion}</span>
          </div>
        )}

        {/* action row */}
        <div className="no-print" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {issue.suggestion && (
            <button
              type="button"
              className="at-btn"
              onClick={copySuggestion}
              style={{ fontSize: 12, padding: "5px 12px" }}
            >
              {copied ? "✓ 已复制" : "复制改写建议"}
            </button>
          )}
          {marked ? (
            <span style={{ fontSize: 11, color: "var(--ink-3)" }}>已标为误报</span>
          ) : (
            <button
              type="button"
              onClick={markFalsePositive}
              disabled={marking}
              style={{
                fontSize: 11, color: "var(--ink-3)", background: "transparent",
                border: 0, padding: "2px 4px", cursor: "pointer",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = "var(--danger)")}
              onMouseLeave={(e) => (e.currentTarget.style.color = "var(--ink-3)")}
            >
              标为误报
            </button>
          )}
          {flash && <span style={{ fontSize: 11, color: "var(--ink-3)" }}>{flash}</span>}
        </div>
      </div>
    </article>
  );
}

/* ---- IssueSection ---- */
function IssueSection({
  id, label, cls, issues, runId, style: extraStyle,
}: {
  id: string;
  label: string;
  cls: "high" | "mid" | "low";
  issues: Issue[];
  runId: string;
  style?: React.CSSProperties;
}) {
  return (
    <div id={id} style={{ marginBottom: 24, ...extraStyle }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <span className={`at-tag at-tag-${cls}`}>{label}</span>
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>{issues.length} 条</span>
        <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {issues.map((issue) => (
          <IssueCard key={issue.id} runId={runId} issue={issue} />
        ))}
      </div>
    </div>
  );
}

/* ---- AdoptionBadge ---- */
function AdoptionBadge({
  adoptionRate, prevTotalIssues,
}: {
  adoptionRate: number | null;
  prevTotalIssues: number | null;
}) {
  if (adoptionRate === null) return null;
  const pct = Math.round(adoptionRate * 100);
  const total = prevTotalIssues ?? 0;
  const resolved = Math.round(adoptionRate * total);

  let tagCls: string;
  let text: string;
  if (pct >= 80) {
    tagCls = "at-tag-ok";
    text = `本次解决 ${resolved}/${total} 项 — 上次的建议大部分采纳了`;
  } else if (pct >= 50) {
    tagCls = "at-tag-mid";
    text = `本次解决 ${resolved}/${total} 项 — 部分建议未落实`;
  } else {
    tagCls = "at-tag-fail";
    text = `本次解决 ${resolved}/${total} 项 — 多数建议未采纳,重点检查这 ${total - resolved} 条`;
  }

  return (
    <div style={{ marginBottom: 12 }}>
      <span className={`at-tag ${tagCls}`} style={{ fontSize: 12.5, padding: "5px 14px" }}>{text}</span>
    </div>
  );
}

/* ---- ProgressPanel ---- */
function ProgressPanel({
  runVersion, currentTotal, prevTotal,
}: {
  runVersion: number | null;
  currentTotal: number;
  prevTotal: number | null;
}) {
  if (runVersion === null || runVersion <= 1 || prevTotal === null) return null;
  const diff = currentTotal - prevTotal;
  const absDiff = Math.abs(diff);

  return (
    <div className="at-card" style={{
      marginTop: 24, padding: "14px 20px",
      display: "flex", alignItems: "center", gap: 10, fontSize: 13,
    }}>
      <span className="mono" style={{
        fontSize: 10, fontWeight: 600, color: "var(--ink-3)",
        textTransform: "uppercase", letterSpacing: "0.06em", flexShrink: 0,
      }}>版本进度</span>
      <span style={{ color: "var(--ink-2)" }}>
        本文档第{" "}
        <strong style={{ color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{runVersion}</strong>{" "}
        版,较上版问题数
        {diff === 0 ? (
          <span style={{ color: "var(--ink-2)", marginLeft: 4 }}>持平</span>
        ) : (
          <span style={{
            marginLeft: 4,
            color: diff < 0 ? "var(--sage)" : "var(--terra)",
            fontVariantNumeric: "tabular-nums",
          }}>
            {diff < 0 ? "↓" : "↑"} {absDiff}（{diff < 0 ? "下降" : "上升"}）
          </span>
        )}
      </span>
    </div>
  );
}

/* ---- DeleteButton ---- */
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
    <button
      className="at-btn"
      style={{ color: "var(--danger)", borderColor: "oklch(0.85 0.10 30)" }}
      type="button"
      onClick={onDelete}
      disabled={busy}
    >
      {busy ? "删除中…" : "删除"}
    </button>
  );
}

/* ---- helpers ---- */
const SEV_MD: Record<Severity, string> = { high: "HIGH", mid: "MEDIUM", low: "LOW" };

function generateMarkdown(
  report: DetectionReport,
  filename: string,
  completedAt: string,
  runId: string,
): string {
  const lines: string[] = [];
  lines.push(`# ${report.project_name || filename}`);
  lines.push("");
  lines.push(`**来源**:${filename}  `);
  lines.push(`**run id**:\`${runId}\`  `);
  lines.push(`**完成于**:${completedAt}  `);
  lines.push(
    `**问题总数**:${report.meta.total_issues}(需修正 ${report.meta.severity_counts.high} · 建议修改 ${report.meta.severity_counts.mid} · 可优化 ${report.meta.severity_counts.low})`,
  );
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

  report.global_warnings.forEach(renderIssue);
  report.requirement_groups.forEach((g) => {
    if (g.issues.length === 0) return;
    lines.push(`## ${g.seq}. ${g.name} (${g.issues.length})`);
    lines.push("");
    g.issues.forEach(renderIssue);
  });

  return lines.join("\n");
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

  const issues = React.useMemo(() => allIssues(report), [report]);
  const highIssues = React.useMemo(() => issues.filter((i) => i.severity === "high"), [issues]);
  const midIssues = React.useMemo(() => issues.filter((i) => i.severity === "mid"), [issues]);
  const lowIssues = React.useMemo(() => issues.filter((i) => i.severity === "low"), [issues]);

  const [copyState, setCopyState] = React.useState<"idle" | "copied" | "error">("idle");
  async function copyAllAsMarkdown(): Promise<void> {
    const md = generateMarkdown(report, filename, completedAt, runId);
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
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 80px" }}>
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
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 80px" }}>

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
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, marginBottom: 20 }}>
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

      {/* AI 综述失败警告 banner — 防止"AI 觉得文档无问题"假阴性误导
          当 LLM 调用 / parse / sanitize 失败时, pipeline.ts 写 meta.d0_error。
          没这个警告用户会以为 issues=0 是 AI 觉得文档完美, 实际是 AI 没跑成功。 */}
      {(report.meta as Record<string, unknown>).d0_error != null && (
        <div role="alert" style={{
          marginBottom: 16, fontSize: 13, color: "#fff",
          background: "var(--high, oklch(0.55 0.18 25))",
          border: "1px solid oklch(0.50 0.20 25)",
          borderRadius: "var(--r-md)", padding: "12px 16px",
          fontWeight: 500, lineHeight: 1.6,
        }}>
          ⚠️ AI 综合审稿生成失败 — 报告仅显示需求清单, 可能漏检关键问题。请点右上角「重新评审」重试。
          <div style={{
            marginTop: 6, fontSize: 11.5, fontFamily: "var(--font-mono)",
            color: "oklch(1 0 0 / 0.85)", fontWeight: 400,
          }}>
            原因: {String((report.meta as Record<string, unknown>).d0_error).slice(0, 200)}
          </div>
        </div>
      )}

      {/* HERO — 3 列 */}
      <section
        aria-labelledby="overview-heading"
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 16 }}
      >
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
          <HolisticReviewView report={holisticReport} severityFilter={sevFilter} />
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
