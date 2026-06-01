"use client";

/**
 * HolisticReviewView —— P5 Phase A "三层架构" Layer 2 综述渲染 (业务端默认 tab)
 *
 * 设计:
 *   - 主题分组卡片: 每个 ReviewTheme 一张大 panel,含标题 + 该主题下所有 items
 *   - 单条 item 三件套: 加粗问题陈述 / 原文证据引用框 / 后果 + 追问
 *   - severity 驱动颜色: high=红 / mid=橙 / low=灰
 *   - title 支持 markdown 风格 **粗体** 内联
 *   - 每条 item 末尾 [→ 跳到原文]: 触发 onJumpToAnchor(把切到文档批注 tab + 滚到对应 mark)
 *   - 顶部小字: closing 一段总评
 *
 * 跨 tab 跳转:
 *   anchor_issue_ids 是 Layer 1 D1~D10 的 issue.id, DocumentAnnotatedView 的
 *   <mark data-issue-mark={id}> 用同样的 id 当 anchor;父组件 (ReportView) 切 tab
 *   后等待 mount,DocumentAnnotatedView 用同样的 jumpTo 找 mark + scrollIntoView
 */

import * as React from "react";
import type {
  HolisticReviewReport,
  ReviewItem,
  ReviewTheme,
} from "@/lib/domain/detectors/d0_holisticReview";
import {
  formatThemeItemCount,
  getAuditedCleanSections,
  getHolisticReviewCounts,
  getReviewItemSeverityMeta,
  getThemeAccentColor,
  getVisibleReviewItems,
  renderReviewHtml,
  renderReviewMarkdown,
  splitBoldSegments,
  splitRichParagraphs,
} from "./holisticReviewViewModel";

interface Props {
  report: HolisticReviewReport;
  /** 触发跨 tab 跳转: 把 viewMode 切到 document + scroll 到对应 mark */
  onJumpToAnchor?: (issueId: string) => void;
  /** 严重度过滤: 空 Set / undefined=全显示, 有值=只显示匹配条目 (支持多选) */
  severityFilter?: Set<"high" | "mid" | "low">;
}

export function HolisticReviewView({ report, onJumpToAnchor, severityFilter }: Props) {
  const { hasFilter, totalItems, filteredTotal } = getHolisticReviewCounts(report, severityFilter);
  const [copied, setCopied] = React.useState(false);

  // 计算"已审过但无问题"的章节列表 (新 D0 prompt 的固定 themes 才有意义)。
  // 如果 themes 全是老格式(自由抽主题),则不显示此提示。
  const auditedClean = getAuditedCleanSections(report);

  async function copyReview(): Promise<void> {
    const md = renderReviewMarkdown(report);
    const html = renderReviewHtml(report);
    try {
      if (typeof window !== "undefined" && "ClipboardItem" in window) {
        const item = new ClipboardItem({
          "text/plain": new Blob([md], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" }),
        });
        await navigator.clipboard.write([item]);
      } else {
        await navigator.clipboard.writeText(md);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* noop */
    }
  }

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* 顶部:综述报告说明 + 复制按钮 */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div
          className="muted"
          style={{
            flex: 1,
            fontSize: 11.5,
            padding: "8px 12px",
            background: "var(--panel-2)",
            border: "1px solid var(--line-soft, var(--line))",
            borderRadius: "var(--r)",
            color: "var(--ink-3)",
          }}
        >
          💼 这是一份综合审稿报告(AI 通读全文,并综合了规则检测结果)。
          共 <b>{report.themes.length}</b> 个主题、
          <b>{hasFilter ? `${filteredTotal}/${totalItems}` : totalItems}</b> 条问题。
        </div>
        <button
          type="button"
          className="btn no-print"
          onClick={copyReview}
          title="把整份综述以富文本格式复制到剪贴板,可粘到 Word / 飞书 / 云效保留格式"
        >
          {copied ? "✓ 已复制" : "📋 复制综述(富文本)"}
        </button>
      </div>

      {/* "已审过无问题"提示 (新 D0 prompt 章节驱动模式专属,避免售前看到章节跳号误以为 AI 漏检) */}
      {auditedClean.length > 0 && (
        <div
          style={{
            marginBottom: 18,
            padding: "10px 14px",
            background: "var(--sage-soft)",
            border: "1px solid oklch(0.80 0.05 175)",
            borderRadius: "var(--r)",
            fontSize: 12,
            color: "var(--sage)",
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
          }}
        >
          <span style={{ flexShrink: 0, fontWeight: 600 }}>✓ 已审过无明显问题:</span>
          <span style={{ flex: 1, color: "var(--ink-2)" }}>
            {auditedClean.join(" / ")}
          </span>
        </div>
      )}

      {/* 主题分组卡片 */}
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {report.themes.map((theme, ti) => {
          const visibleItems = getVisibleReviewItems(theme, severityFilter);
          if (visibleItems.length === 0) return null;
          return (
            <ThemeCard
              key={ti}
              theme={theme}
              visibleItems={visibleItems}
              onJumpToAnchor={onJumpToAnchor}
            />
          );
        })}
      </div>

      {/* closing 总评 */}
      {report.closing && (
        <div
          style={{
            marginTop: 24,
            padding: "16px 20px",
            background: "var(--accent-soft)",
            border: "1px solid var(--accent-line)",
            borderRadius: "var(--r-md)",
            fontSize: 13,
            lineHeight: 1.7,
            color: "var(--ink)",
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: "var(--accent-strong)",
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              marginBottom: 6,
            }}
          >
            总评
          </div>
          <RichBlock text={report.closing} />
        </div>
      )}
    </div>
  );
}

function ThemeCard({
  theme,
  visibleItems,
  onJumpToAnchor,
}: {
  theme: ReviewTheme;
  /** 过滤后要展示的 items（可能是 theme.items 的子集） */
  visibleItems: ReviewTheme["items"];
  onJumpToAnchor?: (issueId: string) => void;
}) {
  // 该主题下最高 sev 决定卡片左条颜色（基于全量 items，不随过滤变）
  const accentColor = getThemeAccentColor(theme);

  return (
    <article
      className="panel"
      style={{
        padding: 0,
        overflow: "hidden",
        borderLeft: `3px solid ${accentColor}`,
      }}
    >
      <header
        style={{
          padding: "14px 18px",
          borderBottom: "1px solid var(--line)",
          background: "var(--panel-2)",
          display: "flex",
          alignItems: "baseline",
          gap: 10,
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: 14,
            fontWeight: 600,
            color: "var(--ink)",
            letterSpacing: "-0.005em",
          }}
        >
          {theme.title}
        </h3>
        <span className="mono muted-2" style={{ fontSize: 11, marginLeft: "auto" }}>
          {formatThemeItemCount(visibleItems.length, theme.items.length)}
        </span>
      </header>
      <div style={{ padding: "8px 18px" }}>
        {visibleItems.map((item, ii) => (
          <ReviewItemRow key={ii} item={item} onJumpToAnchor={onJumpToAnchor} />
        ))}
      </div>
    </article>
  );
}

function ReviewItemRow({
  item,
  onJumpToAnchor,
}: {
  item: ReviewItem;
  onJumpToAnchor?: (issueId: string) => void;
}) {
  const { color, background, label, firstAnchor } = getReviewItemSeverityMeta(item);

  return (
    <div
      style={{
        padding: "12px 0",
        borderBottom: "1px solid var(--line-soft, var(--line))",
      }}
    >
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <span
          style={{
            flexShrink: 0,
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: "0.04em",
            padding: "2px 6px",
            borderRadius: 3,
            color,
            background,
            marginTop: 3,
          }}
        >
          {label}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* 问题陈述 (markdown 粗体支持) */}
          <div
            style={{
              fontSize: 13,
              lineHeight: 1.6,
              color: "var(--ink)",
              marginBottom: item.evidence || item.consequence || item.ask ? 6 : 0,
            }}
          >
            <RichText text={item.title} />
          </div>

          {/* 原文证据 */}
          {item.evidence && (
            <blockquote
              style={{
                margin: "4px 0",
                padding: "6px 10px",
                borderLeft: `3px solid ${color}`,
                background,
                borderRadius: "0 var(--r) var(--r) 0",
                fontSize: 12,
                lineHeight: 1.6,
                color: "var(--ink-2)",
                fontFamily: "var(--font-mono)",
              }}
            >
              「{item.evidence}」
            </blockquote>
          )}

          {/* 后果 */}
          {item.consequence && (
            <div
              style={{
                marginTop: 4,
                fontSize: 12,
                lineHeight: 1.55,
                color: "var(--ink-2)",
                display: "flex",
                gap: 6,
                alignItems: "flex-start",
              }}
            >
              <span style={{ flexShrink: 0, color }}>⚠</span>
              <span style={{ flex: 1 }}>
                <b style={{ color }}>后果:</b> <RichText text={item.consequence} />
              </span>
            </div>
          )}

          {/* 追问 */}
          {item.ask && (
            <div
              style={{
                marginTop: 4,
                fontSize: 12,
                lineHeight: 1.55,
                color: "var(--ink-2)",
                display: "flex",
                gap: 6,
                alignItems: "flex-start",
              }}
            >
              <span style={{ flexShrink: 0 }}>💬</span>
              <span style={{ flex: 1 }}>
                <b>需要明确:</b> <RichText text={item.ask} />
              </span>
            </div>
          )}

          {/* 跳到原文 */}
          {firstAnchor && onJumpToAnchor && (
            <button
              type="button"
              className="no-print"
              onClick={() => onJumpToAnchor(firstAnchor)}
              style={{
                marginTop: 8,
                background: "transparent",
                border: 0,
                padding: 0,
                cursor: "pointer",
                fontSize: 11.5,
                color: "var(--accent-strong)",
                textDecoration: "none",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
              onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
            >
              → 跳到原文位置
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 极简 markdown 粗体渲染: **xxx** → <b>xxx</b>。
 * D0 prompt 教 LLM 用 **xxx** 标关键词,这里只支持这一种语法,简单 + 安全。
 */
function RichText({ text }: { text: string }) {
  const parts = splitBoldSegments(text);
  return (
    <>
      {parts.map((part, i) => {
        if (part.bold) {
          return (
            <b key={i} style={{ fontWeight: 600, color: "var(--ink)" }}>
              {part.text}
            </b>
          );
        }
        return <React.Fragment key={i}>{part.text}</React.Fragment>;
      })}
    </>
  );
}

/**
 * RichBlock —— 块级文本渲染. 在 RichText (内联粗体) 基础上增加:
 *   - `\n\n` (两个换行) → 段落分隔, 渲染成多个 <p>
 *
 * 用于 closing (D0 综述总评). 一段流水账 → 视觉分块, 但文字风格仍口语化.
 */
function RichBlock({ text }: { text: string }) {
  const paragraphs = splitRichParagraphs(text);
  if (paragraphs.length === 0) return null;
  return (
    <>
      {paragraphs.map((para, i) => (
        <p
          key={i}
          style={{
            margin: i === paragraphs.length - 1 ? 0 : "0 0 10px",
            lineHeight: 1.7,
          }}
        >
          <RichText text={para} />
        </p>
      ))}
    </>
  );
}
