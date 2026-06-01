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
import type { VerificationReport } from "@/lib/domain/verificationTypes";
import type { ScoreBreakdown } from "@/lib/domain/scoring";
import { Sprig } from "@/components/ui/Sprig";
import { AdoptionBar, IssueGroup } from "./VerificationIssueGroups";
import { RerunConfirmModal } from "./RerunConfirmModal";
import {
  calculateAdoptionPct,
  fmtFull,
  getReviewSuggestionStats,
  gradeColor as getGradeColor,
  splitVerificationIssues,
} from "./verificationViewModel";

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
  const { cantTellCount, cantTellRatio, shouldSuggestReview } = getReviewSuggestionStats(issues);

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

  const adoptionPct = calculateAdoptionPct(adoptionRate, resolvedCount, totalIssues);
  const { resolvedItems, persistsItems, cantTellItems } = splitVerificationIssues(issues);
  const scoreGradeColor = getGradeColor(runGrade);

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
                      color: scoreGradeColor,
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
