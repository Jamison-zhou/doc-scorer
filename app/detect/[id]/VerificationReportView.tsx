"use client";

/**
 * VerificationReportView —— 验证模式报告页 · Atelier Wave 2B
 *
 * 触发条件: run.verification_report != null (有 prev_run_id 的修订版)
 *
 * 布局:
 *   - eyebrow + at-h1 文件名 + 版本号
 *   - Hero 双列: 左=进度数字+进度条, 右=数量摘要+评分
 *   - 💡 summary 一句话
 *   - 问题列表: 已解决 / 仍存在 / 无法判断 三组
 *   - 底部链接: 查看上版完整报告
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { VerificationReport, VerificationIssueResult } from "@/lib/domain/verificationTypes";
import type { ScoreBreakdown } from "@/lib/domain/scoring";
import { Sprig } from "@/components/ui/Sprig";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface Props {
  runId: string;
  runVersion?: number | null;
  completedAt: string;
  filename: string;
  verificationReport: VerificationReport;
  scoreBreakdown?: ScoreBreakdown | null;
  runScore?: number | null;
  runGrade?: string | null;
  prevRunId?: string | null;
  adoptionRate?: number | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtFull(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 严重度对应主色 */
function sevColor(sev: "high" | "mid" | "low"): string {
  if (sev === "high") return "var(--high)";
  if (sev === "mid") return "oklch(0.55 0.14 80)";
  return "var(--ink-mute, var(--ink-3))";
}

/** 严重度对应软背景 */
function sevSoftBg(sev: "high" | "mid" | "low"): string {
  if (sev === "high") return "var(--high-soft)";
  if (sev === "mid") return "var(--mid-soft)";
  return "var(--low-soft)";
}

/** 严重度标签文字 */
function sevLabel(sev: "high" | "mid" | "low"): string {
  if (sev === "high") return "HIGH";
  if (sev === "mid") return "MID";
  return "LOW";
}

// ---------------------------------------------------------------------------
// 子组件: 进度条
// ---------------------------------------------------------------------------

function AdoptionBar({ resolvedCount, total }: { resolvedCount: number; total: number }) {
  const pct = total > 0 ? Math.round((resolvedCount / total) * 100) : 0;
  const barColor =
    pct === 100
      ? "var(--sage)"
      : pct >= 50
        ? "oklch(0.55 0.12 175)"
        : "var(--terra)";

  return (
    <div style={{ width: "100%" }}>
      {/* 进度条轨道 */}
      <div
        style={{
          height: 10,
          borderRadius: 99,
          background: "oklch(0.93 0.01 280)",
          overflow: "hidden",
          boxShadow: "inset 0 1px 2px oklch(0.20 0.04 280 / 0.08)",
        }}
      >
        <div
          style={{
            height: "100%",
            borderRadius: 99,
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${barColor}, oklch(0.60 0.10 175))`,
            transition: "width 700ms cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>
      <div
        className="mono"
        style={{
          marginTop: 5,
          fontSize: 11,
          color: "var(--ink-3)",
          textAlign: "right",
        }}
      >
        {pct}% 已解决
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 子组件: 单条 issue 结果卡
// ---------------------------------------------------------------------------

function IssueResultRow({ item }: { item: VerificationIssueResult }) {
  const isResolved = item.status === "resolved";
  const isCantTell = item.status === "cant_tell";

  const statusIcon = isResolved ? "✓" : isCantTell ? "?" : "✗";
  const statusColor = isResolved
    ? "var(--sage)"
    : isCantTell
      ? "var(--ink-3)"
      : sevColor(item.severity);
  const statusText = isResolved
    ? "已确认修复"
    : isCantTell
      ? "LLM 无法从本版文档中确认（已计入“未解决”）"
      : "本版仍存在该问题";

  return (
    <div
      style={{
        padding: "12px 16px",
        borderRadius: "var(--r)",
        background: isResolved
          ? "oklch(0.96 0.02 165 / 0.5)"
          : isCantTell
            ? "oklch(0.97 0.005 280 / 0.6)"
            : `${sevSoftBg(item.severity)}`,
        border: `1px solid ${
          isResolved
            ? "oklch(0.82 0.05 175)"
            : isCantTell
              ? "oklch(0.88 0.005 280)"
              : sevColor(item.severity) + "44"
        }`,
        display: "flex",
        flexDirection: "column",
        gap: 5,
      }}
    >
      {/* title 行 */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontStyle: "italic",
            fontSize: 14.5,
            fontWeight: 600,
            color: "var(--ink)",
            flex: "1 1 auto",
          }}
        >
          「{item.issueTitle}」
        </span>
        {/* severity badge — 仅在"仍存在"时显示 */}
        {!isResolved && !isCantTell && (
          <span
            style={{
              fontSize: 10,
              fontFamily: "var(--font-mono)",
              fontWeight: 700,
              letterSpacing: "0.08em",
              padding: "2px 7px",
              borderRadius: 999,
              background: sevSoftBg(item.severity),
              color: sevColor(item.severity),
              border: `1px solid ${sevColor(item.severity)}55`,
              flexShrink: 0,
            }}
          >
            {sevLabel(item.severity)}
          </span>
        )}
      </div>

      {/* 状态行 */}
      <div
        style={{
          fontSize: 12.5,
          color: statusColor,
          display: "flex",
          alignItems: "flex-start",
          gap: 5,
        }}
      >
        <span style={{ fontWeight: 700, flexShrink: 0 }}>{statusIcon}</span>
        <span>{statusText}</span>
      </div>

      {/* evidence 行 */}
      {item.evidence && (
        <div
          style={{
            marginTop: 2,
            fontSize: 12,
            color: "var(--ink-3)",
            fontStyle: "italic",
            lineHeight: 1.55,
            paddingLeft: 13,
            borderLeft: "2px solid oklch(0.86 0.018 75)",
          }}
        >
          原文依据：{item.evidence}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 子组件: 问题分组区块
// ---------------------------------------------------------------------------

function IssueGroup({
  title,
  icon,
  iconColor,
  items,
  defaultOpen = true,
}: {
  title: string;
  icon: string;
  iconColor: string;
  items: VerificationIssueResult[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = React.useState(defaultOpen);

  if (items.length === 0) return null;

  return (
    <div
      className="at-card"
      style={{ padding: 0, overflow: "hidden" }}
    >
      {/* 组头 */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "14px 20px",
          background: "none",
          cursor: "pointer",
          borderBottom: open ? "1px solid var(--line)" : "none",
          textAlign: "left",
        }}
        aria-expanded={open}
      >
        <span style={{ fontSize: 15, color: iconColor }}>{icon}</span>
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: iconColor,
            flex: "1 1 auto",
          }}
        >
          {title}
        </span>
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            color: "var(--ink-3)",
            background: "oklch(0.95 0.006 280)",
            borderRadius: 999,
            padding: "2px 9px",
          }}
        >
          {items.length}
        </span>
        {/* chevron */}
        <span
          style={{
            fontSize: 10,
            color: "var(--ink-3)",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 200ms",
            marginLeft: 4,
          }}
        >
          ▾
        </span>
      </button>

      {/* 内容 */}
      {open && (
        <div
          style={{
            padding: "14px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {items.map((item) => (
            <IssueResultRow key={item.issueRef} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 子组件: 重新评审确认 modal
// ---------------------------------------------------------------------------

function RerunConfirmModal({
  pending,
  onConfirm,
  onCancel,
}: {
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelBtnRef = React.useRef<HTMLButtonElement>(null);

  // 打开时 focus 到取消按钮
  React.useEffect(() => {
    cancelBtnRef.current?.focus();
  }, []);

  // ESC 关闭
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  return (
    /* 全屏 overlay */
    <div
      onClick={onCancel}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0 0 0 / 0.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "24px",
      }}
    >
      {/* 居中 panel — 阻止 overlay click 冒泡 */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rerun-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="panel"
        style={{
          width: "100%",
          maxWidth: 480,
          padding: "28px",
          borderRadius: "var(--r)",
          background: "var(--surface, #fff)",
          boxShadow: "0 8px 40px oklch(0 0 0 / 0.18)",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        {/* 标题 */}
        <h2
          id="rerun-modal-title"
          style={{
            margin: 0,
            fontFamily: "var(--font-display)",
            fontStyle: "italic",
            fontSize: 22,
            fontWeight: 600,
            color: "var(--ink)",
            lineHeight: 1.25,
          }}
        >
          确认重新评审本版？
        </h2>

        {/* 描述 */}
        <p
          style={{
            margin: 0,
            fontSize: 13.5,
            color: "var(--ink-3)",
            lineHeight: 1.7,
          }}
        >
          系统将忽略验证模式，对当前文档跑一次完整审查。
          <br />
          如果你做了较大改写，这能帮你发现验证模式漏掉的新问题。
          <br />
          新报告会作为后续修订版的新评分基线。
        </p>

        {/* 警告行 */}
        <div
          style={{
            padding: "10px 14px",
            borderRadius: "var(--r)",
            background: "oklch(0.97 0.06 80 / 0.85)",
            border: "1px solid oklch(0.80 0.12 80)",
            fontSize: 13,
            color: "oklch(0.38 0.10 75)",
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
          }}
        >
          <span style={{ flexShrink: 0 }}>⚠</span>
          <span>这会消耗一次完整 LLM 检测配额（约 30–60s）。</span>
        </div>

        {/* 按钮组 */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
            marginTop: 4,
          }}
        >
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="at-btn"
            style={{
              fontSize: 13,
              padding: "8px 18px",
              background: "none",
              border: "1px solid var(--line)",
              color: "var(--ink-2)",
              cursor: "pointer",
            }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            aria-disabled={pending}
            className="at-btn-solid"
            style={{
              fontSize: 13,
              padding: "8px 20px",
              cursor: pending ? "not-allowed" : "pointer",
              opacity: pending ? 0.6 : 1,
            }}
          >
            {pending ? "提交中…" : "确认重新评审 →"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 主组件
// ---------------------------------------------------------------------------

export function VerificationReportView({
  runId,
  runVersion,
  completedAt,
  filename,
  verificationReport,
  scoreBreakdown: _scoreBreakdown,
  runScore,
  runGrade,
  prevRunId,
  adoptionRate,
}: Props) {
  const router = useRouter();
  const [rerunPending, setRerunPending] = React.useState(false);
  const [rerunError, setRerunError] = React.useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = React.useState(false);

  // 触发按钮 ref — modal 关闭后归还焦点
  const rerunBtnRef = React.useRef<HTMLButtonElement>(null);

  const { issues, summary, resolvedCount, remainingCount } = verificationReport;
  const totalIssues = resolvedCount + remainingCount;

  // ---- 大变更提示 (Task B): cant_tell 比例 ≥ 40% 时显示 banner ----
  const cantTellCount = issues.filter((i) => i.status === "cant_tell").length;
  const cantTellRatio = issues.length > 0 ? cantTellCount / issues.length : 0;
  const shouldSuggestReview = cantTellRatio >= 0.4;

  // ---- 重新评审 handler（无 confirm，由 modal 调用）----
  async function handleRerunBaseline() {
    setShowConfirmModal(false);
    setRerunPending(true);
    setRerunError(null);
    try {
      const res = await fetch(`/api/runs/${runId}/rerun-baseline`, { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { message?: string }).message ?? `HTTP ${res.status}`);
      }
      const { runId: newRunId } = await res.json() as { runId: string };
      router.push(`/detect/${newRunId}`);
    } catch (e) {
      setRerunError(e instanceof Error ? e.message : "未知错误，请重试");
      setRerunPending(false);
    }
  }

  // 采纳率: 优先 adoptionRate 字段; 否则自己算
  const adoptionPct =
    adoptionRate !== null && adoptionRate !== undefined
      ? Math.round(adoptionRate * 100)
      : totalIssues > 0
        ? Math.round((resolvedCount / totalIssues) * 100)
        : 0;

  // 分组
  const resolvedItems = issues.filter((i) => i.status === "resolved");
  const persistsItems = issues.filter((i) => i.status === "persists");
  const cantTellItems = issues.filter((i) => i.status === "cant_tell");

  // 评分显示颜色
  const gradeColor =
    runGrade === "A"
      ? "oklch(0.55 0.12 175)"
      : runGrade === "B"
        ? "oklch(0.55 0.14 60)"
        : runGrade === "D"
          ? "oklch(0.42 0.18 30)"
          : "var(--terra)";

  return (
    <main>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 24px 80px" }}>

        {/* ── eyebrow ── */}
        <div className="at-eyebrow" style={{ marginBottom: 6 }}>
          <span className="at-eyebrow-rule" />
          <span>STUDIO · 修订验证报告</span>
          <span
            className="mono"
            style={{
              color: "var(--ink-3)",
              letterSpacing: 0,
              textTransform: "none",
              fontSize: 11,
              fontFamily: "var(--font-mono)",
            }}
          >
            {fmtFull(completedAt)}
          </span>
        </div>

        {/* ── title ── */}
        <h1
          className="at-h1"
          style={{ margin: "0 0 4px", fontSize: 44, lineHeight: 1.1 }}
        >
          <em>「{filename}」</em>
        </h1>
        {runVersion && (
          <div
            className="mono"
            style={{
              fontSize: 12,
              color: "var(--ink-3)",
              marginBottom: 20,
              letterSpacing: "0.02em",
            }}
          >
            第 {runVersion} 版
          </div>
        )}

        {/* ── Hero 双列 ── */}
        <section
          aria-labelledby="vr-overview-heading"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
            marginBottom: 16,
          }}
        >
          <h2 id="vr-overview-heading" className="sr-only">
            修订进度概览
          </h2>

          {/* 左列: 大数字 + 进度条 */}
          <div
            className="at-card at-card-warm"
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "28px 28px 22px",
              position: "relative",
              overflow: "hidden",
              gap: 16,
              minHeight: 200,
            }}
          >
            <div style={{ position: "absolute", top: 14, left: 18 }}>
              <Sprig size={16} />
            </div>
            <div className="at-card-eyebrow" style={{ alignSelf: "flex-start" }}>
              ADOPTION · 采纳率
            </div>

            {/* 大数字 */}
            <div
              style={{
                fontFamily: "var(--font-display)",
                fontStyle: "italic",
                fontSize: 52,
                lineHeight: 1,
                fontWeight: 400,
                letterSpacing: "-0.03em",
                fontVariantNumeric: "tabular-nums",
                color:
                  adoptionPct === 100
                    ? "var(--sage)"
                    : adoptionPct < 50
                      ? "var(--terra)"
                      : "var(--ink)",
              }}
            >
              {resolvedCount}/{totalIssues}
            </div>

            {/* 进度条 */}
            <div style={{ width: "100%", maxWidth: 260 }}>
              <AdoptionBar resolvedCount={resolvedCount} total={totalIssues} />
            </div>

            {/* 采纳率标签 */}
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color:
                  adoptionPct === 100
                    ? "var(--sage)"
                    : adoptionPct < 50
                      ? "var(--terra)"
                      : "var(--ink-2)",
              }}
            >
              采纳率 {adoptionPct}%
              {adoptionPct === 100 && <span style={{ marginLeft: 4 }}>✨</span>}
            </div>
          </div>

          {/* 右列: 数量摘要 + 评分 */}
          <div
            className="at-card"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              padding: "24px 26px",
              justifyContent: "center",
            }}
          >
            <div className="at-card-eyebrow">SUMMARY · 修订摘要</div>

            <div
              style={{
                fontSize: 13.5,
                color: "var(--ink-2)",
                display: "flex",
                flexDirection: "column",
                gap: 7,
              }}
            >
              <div>
                上版共{" "}
                <strong
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 18,
                    color: "var(--ink)",
                  }}
                >
                  {totalIssues}
                </strong>{" "}
                条问题
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "var(--sage)",
                    flexShrink: 0,
                  }}
                />
                <span>
                  本版已解决{" "}
                  <strong style={{ color: "var(--sage)" }}>{resolvedCount}</strong>{" "}
                  条 ({adoptionPct}%)
                </span>
              </div>
              {remainingCount > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: "var(--terra)",
                      flexShrink: 0,
                    }}
                  />
                  <span>
                    仍存在{" "}
                    <strong style={{ color: "var(--terra)" }}>{remainingCount}</strong>{" "}
                    条
                  </span>
                </div>
              )}
              {remainingCount === 0 && (
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--sage)",
                    fontFamily: "var(--font-display)",
                    fontStyle: "italic",
                  }}
                >
                  所有问题均已修复 ✓
                </div>
              )}
            </div>

            {/* 评分 chip */}
            {runScore !== null && runScore !== undefined && (
              <div
                style={{
                  marginTop: 6,
                  padding: "10px 16px",
                  borderRadius: "var(--r)",
                  background: "oklch(0.96 0.016 75)",
                  border: "1px solid var(--line)",
                  display: "flex",
                  alignItems: "baseline",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--font-display)",
                    fontStyle: "italic",
                    fontSize: 32,
                    lineHeight: 1,
                    color: "var(--ink)",
                    fontWeight: 400,
                  }}
                >
                  {runScore}
                </span>
                <span style={{ fontSize: 13, color: "var(--ink-3)" }}>/100</span>
                {runGrade && (
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontStyle: "italic",
                      fontSize: 18,
                      color: gradeColor,
                      marginLeft: 4,
                    }}
                  >
                    {runGrade} 级
                  </span>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ── Task B: 大变更提示 banner ──
            cant_tell 比例 ≥ 40% 时出现，提示用户建议点「重新评审」。
            纯前端计算，不依赖后端 size delta。
        */}
        {shouldSuggestReview && (
          <div
            style={{
              margin: "12px 0 16px",
              padding: "14px 18px",
              borderRadius: "var(--r)",
              background: "oklch(0.97 0.06 80 / 0.85)",
              border: "1px solid oklch(0.80 0.12 80)",
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
            role="alert"
          >
            <span style={{ fontSize: 16, flexShrink: 0, lineHeight: 1.5 }}>⚠</span>
            <p style={{ margin: 0, fontSize: 13.5, color: "oklch(0.38 0.10 75)", lineHeight: 1.6 }}>
              本次修订较大，系统对{" "}
              <strong>
                {cantTellCount}/{issues.length} 条
              </strong>
              问题（{Math.round(cantTellRatio * 100)}%）无法判断。
              建议点击下方「重新评审」按钮获得完整评估。
            </p>
          </div>
        )}

        {/* ── summary 一句话 ── */}
        {summary && (
          <div
            className="at-card"
            style={{
              padding: "14px 20px",
              marginBottom: 24,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              background: "oklch(0.97 0.012 75 / 0.7)",
            }}
          >
            <span style={{ fontSize: 16, flexShrink: 0 }}>💡</span>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                color: "var(--ink-2)",
                lineHeight: 1.6,
                fontFamily: "var(--font-display)",
                fontStyle: "italic",
              }}
            >
              {summary}
            </p>
          </div>
        )}

        {/* ── 分隔线 ── */}
        <div className="at-deckle" style={{ margin: "20px 0" }}>
          <span className="at-deckle-ico">✦</span>
        </div>

        {/* ── 问题列表区 ── */}
        <section
          aria-labelledby="vr-issues-heading"
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <h2
            id="vr-issues-heading"
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "var(--ink-3)",
              margin: "0 0 4px",
            }}
          >
            ISSUE REVIEW · 逐条验证
          </h2>

          {/* 已解决 */}
          <IssueGroup
            title="已解决"
            icon="✓"
            iconColor="var(--sage)"
            items={resolvedItems}
            defaultOpen={resolvedCount < 8}
          />

          {/* 仍存在 */}
          <IssueGroup
            title="仍存在 — 待修订"
            icon="✗"
            iconColor="var(--terra)"
            items={persistsItems}
            defaultOpen={true}
          />

          {/* 无法判断 */}
          <IssueGroup
            title="无法判断"
            icon="?"
            iconColor="var(--ink-3)"
            items={cantTellItems}
            defaultOpen={true}
          />

          {/* 全部解决时的成功态 */}
          {remainingCount === 0 && resolvedCount > 0 && (
            <div
              className="at-card"
              style={{
                padding: "24px",
                textAlign: "center",
                background:
                  "linear-gradient(180deg, oklch(0.96 0.04 165 / 0.4), oklch(0.94 0.04 165 / 0.3))",
              }}
            >
              <div style={{ fontSize: 40, color: "var(--sage)" }}>✓</div>
              <p
                style={{
                  fontFamily: "var(--font-display)",
                  fontStyle: "italic",
                  fontSize: 22,
                  marginTop: 8,
                  color: "var(--sage)",
                }}
              >
                所有 {resolvedCount} 条问题均已修复
              </p>
            </div>
          )}
        </section>

        {/* ── 底部链接区（提交新版本 + 查看上版 + 重新评审按钮） ── */}
        <div
          style={{
            marginTop: 32,
            padding: "16px 0",
            borderTop: "1px solid var(--line)",
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          {/* 主操作：提交新版本 */}
          <a
            href={`/?prev=${encodeURIComponent(runId)}`}
            className="at-btn at-btn-solid"
            style={{ padding: "14px 24px", whiteSpace: "nowrap" }}
          >
            提交新版本 <span className="at-btn-arrow">→</span>
          </a>

          {prevRunId && (
            <>
              <span style={{ fontSize: 13, color: "var(--ink-3)" }}>上版完整报告：</span>
              <Link
                href={`/detect/${prevRunId}`}
                className="at-btn"
                style={{ fontSize: 13, padding: "8px 18px" }}
              >
                查看上版完整报告
                <span className="at-btn-arrow">→</span>
              </Link>
            </>
          )}

          {/* 重新评审 escape hatch —— 次要操作，用中性色，hover 变 accent */}
          <button
            ref={rerunBtnRef}
            type="button"
            onClick={() => setShowConfirmModal(true)}
            disabled={rerunPending}
            aria-disabled={rerunPending}
            className="at-btn"
            style={{
              fontSize: 13,
              padding: "8px 18px",
              color: rerunPending ? "var(--ink-3)" : "var(--ink-2)",
              background: "none",
              border: "1px solid var(--line)",
              cursor: rerunPending ? "not-allowed" : "pointer",
              opacity: rerunPending ? 0.6 : 1,
              // hover 通过 at-btn 基类样式处理，此处仅覆盖默认颜色
            }}
            title="用完整审查重跑本版，适用于大幅改写后"
          >
            {rerunPending ? "提交中…" : "重新评审本版"}
          </button>

          {/* 错误提示：内联小字，不挡主操作 */}
          {rerunError && (
            <span
              style={{
                fontSize: 12,
                color: "var(--terra)",
                flexBasis: "100%",
                marginTop: 4,
              }}
              role="alert"
            >
              重新评审失败：{rerunError}
            </span>
          )}
        </div>

        {/* ── 页脚 ── */}
        <footer
          style={{
            marginTop: 48,
            borderTop: "1px solid var(--line)",
            paddingTop: 24,
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "baseline",
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "var(--ink-3)",
          }}
        >
          <span>doc-scorer · 修订验证</span>
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontStyle: "italic",
              textTransform: "none",
              letterSpacing: "-0.005em",
              fontSize: 14,
              color: "var(--terra)",
            }}
          >
            「改完了才算改，没改就不算改。」
          </span>
          <span style={{ textAlign: "right" }}>
            <span className="mono">{runId}</span>
          </span>
        </footer>
      </div>

      {/* ── 重新评审确认 modal ── */}
      {showConfirmModal && (
        <RerunConfirmModal
          pending={rerunPending}
          onConfirm={handleRerunBaseline}
          onCancel={() => {
            setShowConfirmModal(false);
            rerunBtnRef.current?.focus();
          }}
        />
      )}
    </main>
  );
}
