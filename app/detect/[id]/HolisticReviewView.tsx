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

interface Props {
  report: HolisticReviewReport;
  /** 触发跨 tab 跳转: 把 viewMode 切到 document + scroll 到对应 mark */
  onJumpToAnchor?: (issueId: string) => void;
}

const SEV_COLOR: Record<string, string> = {
  high: "var(--high)",
  mid: "oklch(0.55 0.14 80)", // 橙
  low: "var(--ink-mute)",
};
const SEV_BG: Record<string, string> = {
  high: "var(--high-soft)",
  mid: "var(--mid-soft)",
  low: "var(--low-soft)",
};
const SEV_LABEL: Record<string, string> = {
  high: "严重",
  mid: "中等",
  low: "轻微",
};

export function HolisticReviewView({ report, onJumpToAnchor }: Props) {
  const totalItems = report.themes.reduce((n, t) => n + t.items.length, 0);

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* 顶部小字: 综述报告说明 */}
      <div
        className="muted"
        style={{
          fontSize: 11.5,
          marginBottom: 18,
          padding: "8px 12px",
          background: "var(--panel-2)",
          border: "1px solid var(--line-soft, var(--line))",
          borderRadius: "var(--r)",
          color: "var(--ink-3)",
        }}
      >
        💼 这是一份综合审稿报告 (LLM 通读全文 + 综合规则检测结果)。
        共 <b>{report.themes.length}</b> 个主题、<b>{totalItems}</b> 条问题。
        点击任一条「→ 跳到原文」可切到「文档批注」tab 看具体哪句话出问题。
      </div>

      {/* 主题分组卡片 */}
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {report.themes.map((theme, ti) => (
          <ThemeCard key={ti} theme={theme} onJumpToAnchor={onJumpToAnchor} />
        ))}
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
          <RichText text={report.closing} />
        </div>
      )}
    </div>
  );
}

function ThemeCard({
  theme,
  onJumpToAnchor,
}: {
  theme: ReviewTheme;
  onJumpToAnchor?: (issueId: string) => void;
}) {
  // 该主题下最高 sev 决定卡片左条颜色
  const maxSev = theme.items.reduce<string>((max, i) => {
    const order: Record<string, number> = { high: 3, mid: 2, low: 1 };
    return (order[i.severity ?? "low"] ?? 0) > (order[max] ?? 0)
      ? (i.severity ?? "low")
      : max;
  }, "low");
  const accentColor = SEV_COLOR[maxSev] ?? SEV_COLOR.low!;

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
          {theme.items.length} 条
        </span>
      </header>
      <div style={{ padding: "8px 18px" }}>
        {theme.items.map((item, ii) => (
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
  const sev = item.severity ?? "low";
  const color = SEV_COLOR[sev] ?? SEV_COLOR.low!;
  const bg = SEV_BG[sev] ?? SEV_BG.low!;
  const sevLabel = SEV_LABEL[sev] ?? "—";
  const firstAnchor = item.anchor_issue_ids?.[0];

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
            background: bg,
            marginTop: 3,
          }}
        >
          {sevLabel}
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
                background: bg,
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
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) {
          return (
            <b key={i} style={{ fontWeight: 600, color: "var(--ink)" }}>
              {p.slice(2, -2)}
            </b>
          );
        }
        return <React.Fragment key={i}>{p}</React.Fragment>;
      })}
    </>
  );
}
