"use client";

import * as React from "react";
import type { Issue } from "@/lib/domain/types";
import { SEV_LABEL, detectorLabel } from "./reportViewLabels";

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
      id={`issue-${issue.id}`}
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

      <div>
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

        <p style={{
          fontSize: 14, lineHeight: 1.65, color: "var(--ink-2)",
          margin: "0 0 12px", maxWidth: 700,
          textDecoration: marked ? "line-through" : "none",
        }}>
          {issue.message}
        </p>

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

export function IssueSection({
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
