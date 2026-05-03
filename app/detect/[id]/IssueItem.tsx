"use client";

/**
 * IssueItem —— 报告页单条 issue (P4 Phase 4 重写)
 *
 * 设计:用 design.css 的 .issue.h/.m/.l 卡片风格,但拆掉 .issue 外层 box,
 * 改成行内嵌入 .panel 的子项 (减少嵌套圆角)。
 *
 * 30 秒任务:
 *   - severity tag + detector + scope (顶部一行)
 *   - message (主体)
 *   - evidence 默认折叠 (前 30 字 + "查看证据" 展开)
 *   - suggestion (cream 高亮 + 复制按钮 — 这是用户主要的"带走"动作)
 *   - "标误报" optimistic UI (立刻 strikethrough)
 */

import * as React from "react";
import type { Issue, Severity } from "@/lib/domain/types";

interface Props {
  runId: string;
  issue: Issue;
}

const SEV_LABEL: Record<Severity, string> = { high: "high", mid: "medium", low: "low" };
const SEV_KEY: Record<Severity, "h" | "m" | "l"> = { high: "h", mid: "m", low: "l" };
const EVIDENCE_PREVIEW = 60;

const Ico = ({ d }: { d: string }) => (
  <svg
    width={12}
    height={12}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);

export function IssueItem({ runId, issue }: Props) {
  const [marked, setMarked] = React.useState(false);
  const [marking, setMarking] = React.useState(false);
  const [showEvidence, setShowEvidence] = React.useState(false);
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
      setFlash("已标为误报,管理员会复盘");
    } catch {
      setMarked(false);
      setFlash("网络异常,请重试");
    } finally {
      setMarking(false);
    }
  }

  const sevClass = SEV_KEY[issue.severity];
  const evidenceLong = issue.evidence.length > EVIDENCE_PREVIEW;

  return (
    <div
      className={`issue ${sevClass}`}
      style={{
        marginLeft: -16,
        marginRight: -16,
        borderRadius: 0,
        border: "none",
        borderBottom: "1px solid var(--line)",
        background: "transparent",
        opacity: marked ? 0.55 : 1,
        transition: "opacity 200ms",
      }}
    >
      {/* 顶部:severity / detector / scope + 标误报 */}
      <div className="top" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="sev-tag">{SEV_LABEL[issue.severity]}</span>
          <span className="det">{issue.detector}</span>
          {issue.affected_seqs.length > 0 && (
            <span className="scope">
              {issue.scope === "cross" ? "cross" : "single"} · seq {issue.affected_seqs.join(", ")}
            </span>
          )}
        </div>
        {marked ? (
          <span className="muted-2" style={{ fontSize: 11 }}>已标误报</span>
        ) : (
          <button
            type="button"
            onClick={markFalsePositive}
            disabled={marking}
            style={{
              fontSize: 11,
              color: "var(--ink-3)",
              background: "transparent",
              border: 0,
              padding: "2px 6px",
              cursor: "pointer",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "var(--danger)")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "var(--ink-3)")}
          >
            标为误报
          </button>
        )}
      </div>

      {/* message */}
      <div
        className="msg"
        style={marked ? { textDecoration: "line-through", color: "var(--ink-3)" } : undefined}
      >
        {issue.message}
      </div>

      {/* evidence 折叠 */}
      {issue.evidence && (
        <div className="ev">
          {evidenceLong && !showEvidence ? (
            <>
              <span>{issue.evidence.slice(0, EVIDENCE_PREVIEW)}…</span>
              <button
                type="button"
                onClick={() => setShowEvidence(true)}
                style={{
                  marginLeft: 8,
                  fontFamily: "var(--font-sans)",
                  fontSize: 11,
                  color: "var(--ink)",
                  background: "transparent",
                  border: 0,
                  cursor: "pointer",
                  textDecoration: "underline",
                  padding: 0,
                }}
              >
                查看完整证据
              </button>
            </>
          ) : (
            <>{issue.evidence}</>
          )}
        </div>
      )}

      {/* suggestion (cream 卡 + 复制) */}
      {issue.suggestion && (
        <div className="sug">
          <span className="lbl">建议</span>
          <div style={{ flex: 1 }}>{issue.suggestion}</div>
          <button
            className="copy"
            type="button"
            title={copied ? "已复制" : "复制建议"}
            onClick={copySuggestion}
          >
            {copied ? <Ico d='<path d="m5 12 5 5L20 7"/>' /> : <Ico d='<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>' />}
          </button>
        </div>
      )}

      {flash && (
        <div
          style={{
            marginTop: 6,
            fontSize: 11,
            color: "var(--ink-3)",
            fontFamily: "var(--font-sans)",
          }}
        >
          {flash}
        </div>
      )}
    </div>
  );
}
