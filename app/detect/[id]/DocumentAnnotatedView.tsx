"use client";

/**
 * DocumentAnnotatedView —— Word 批注式文档视角 (P5 Phase A 重做)
 *
 * 布局:
 *   ┌──────────────────────────────┬──────────────────┐
 *   │ 左 ~70%: 文档全文              │ 右 ~30%: 批注气泡 │
 *   │   - 内联 <mark> 高亮 issue     │   每条气泡按 mark │
 *   │     evidence,sev 色            │   的 top 对齐      │
 *   │   - white-space: pre-wrap      │                   │
 *   └──────────────────────────────┴──────────────────┘
 *
 * 算法:
 *   1. text + visible issues → buildSegments() 切成 [text|mark|text|mark...]
 *      用贪心 indexOf, 重叠区间取最早
 *   2. mount 后 useLayoutEffect 拿每个 mark 的 offsetTop,把对应气泡 absolute 定位
 *   3. 找不到 evidence 的 issue 归到底部"未定位"段
 *
 * 降级:
 *   - extractedText 为 null:不渲染本组件,父组件回退到原 DocumentEvidenceRow
 *   - issue.evidence 为空:进入"未定位"段
 */

import * as React from "react";
import type { Issue, Severity } from "@/lib/domain/types";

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
const SEV_LABEL: Record<Severity, string> = {
  high: "HIGH",
  mid: "MED",
  low: "LOW",
};

type Segment =
  | { kind: "text"; text: string }
  | { kind: "mark"; text: string; issueId: string; severity: Severity };

interface BuildResult {
  segments: Segment[];
  anchoredIssueIds: Set<string>;
  unanchoredIssues: Issue[];
}

function buildSegments(text: string, issues: Issue[]): BuildResult {
  const intervals: Array<{ start: number; end: number; issue: Issue }> = [];
  for (const iss of issues) {
    if (!iss.evidence) continue;
    const idx = text.indexOf(iss.evidence);
    if (idx === -1) continue;
    intervals.push({ start: idx, end: idx + iss.evidence.length, issue: iss });
  }
  intervals.sort((a, b) => a.start - b.start || a.end - b.end);

  const kept: typeof intervals = [];
  let lastEnd = -1;
  for (const iv of intervals) {
    if (iv.start >= lastEnd) {
      kept.push(iv);
      lastEnd = iv.end;
    }
    // 重叠则丢(后面会归到 unanchored)
  }
  const keptIds = new Set(kept.map((k) => k.issue.id));

  const segments: Segment[] = [];
  let pos = 0;
  for (const iv of kept) {
    if (iv.start > pos) segments.push({ kind: "text", text: text.slice(pos, iv.start) });
    segments.push({
      kind: "mark",
      text: text.slice(iv.start, iv.end),
      issueId: iv.issue.id,
      severity: iv.issue.severity,
    });
    pos = iv.end;
  }
  if (pos < text.length) segments.push({ kind: "text", text: text.slice(pos) });

  const unanchored = issues.filter((i) => !keptIds.has(i.id));
  return { segments, anchoredIssueIds: keptIds, unanchoredIssues: unanchored };
}

interface Props {
  runId: string;
  extractedText: string;
  issues: Issue[]; // 已经按 detector filter / 严重度过滤完
}

export function DocumentAnnotatedView({ runId, extractedText, issues }: Props) {
  const built = React.useMemo(
    () => buildSegments(extractedText, issues),
    [extractedText, issues],
  );

  const [activeIssueId, setActiveIssueId] = React.useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const bubblesRef = React.useRef<Map<string, HTMLDivElement>>(new Map());
  const [bubbleTops, setBubbleTops] = React.useState<Map<string, number>>(new Map());

  // 测算每个 mark 的 offsetTop 相对于 container,把对应 bubble absolute 上去
  React.useLayoutEffect(() => {
    function measure(): void {
      const container = containerRef.current;
      if (!container) return;
      const containerTop = container.getBoundingClientRect().top;
      const marks = container.querySelectorAll<HTMLElement>("[data-issue-mark]");
      const next = new Map<string, number>();
      const usedTops: number[] = [];
      marks.forEach((m) => {
        const id = m.dataset.issueMark!;
        const rectTop = m.getBoundingClientRect().top;
        let top = rectTop - containerTop;
        // 防重叠:相邻 bubble 至少差 BUBBLE_MIN_GAP
        const BUBBLE_MIN_GAP = 70;
        const last = usedTops[usedTops.length - 1] ?? -Infinity;
        if (top - last < BUBBLE_MIN_GAP) {
          top = last + BUBBLE_MIN_GAP;
        }
        usedTops.push(top);
        next.set(id, top);
      });
      setBubbleTops(next);
    }
    measure();
    const ro = new ResizeObserver(measure);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [built.segments]);

  function jumpTo(issueId: string): void {
    const el = containerRef.current?.querySelector<HTMLElement>(
      `[data-issue-mark="${CSS.escape(issueId)}"]`,
    );
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setActiveIssueId(issueId);
  }

  return (
    <div>
      <div
        ref={containerRef}
        style={{
          position: "relative",
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) 320px",
          gap: 24,
          alignItems: "start",
        }}
      >
        {/* 左:文档全文 + 内联 marks */}
        <article
          style={{
            padding: "20px 24px",
            background: "var(--panel)",
            border: "1px solid var(--line)",
            borderRadius: "var(--r-md)",
            fontSize: 13.5,
            lineHeight: 1.85,
            color: "var(--ink)",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {built.segments.map((seg, i) => {
            if (seg.kind === "text") return <React.Fragment key={i}>{seg.text}</React.Fragment>;
            const isActive = seg.issueId === activeIssueId;
            return (
              <mark
                key={i}
                data-issue-mark={seg.issueId}
                onClick={() => setActiveIssueId(seg.issueId)}
                style={{
                  background: SEV_BG[seg.severity],
                  color: "inherit",
                  padding: "1px 2px",
                  borderRadius: 2,
                  borderBottom: `2px solid ${SEV_COLOR[seg.severity]}`,
                  cursor: "pointer",
                  outline: isActive ? `2px solid ${SEV_COLOR[seg.severity]}` : "none",
                  outlineOffset: 1,
                  transition: "outline 80ms",
                }}
              >
                {seg.text}
              </mark>
            );
          })}
        </article>

        {/* 右:批注气泡列(absolute 定位到 mark 的 top) */}
        <div style={{ position: "relative", minHeight: 200 }}>
          {issues
            .filter((i) => built.anchoredIssueIds.has(i.id))
            .map((iss) => {
              const top = bubbleTops.get(iss.id);
              const isActive = iss.id === activeIssueId;
              return (
                <div
                  key={iss.id}
                  ref={(el) => {
                    if (el) bubblesRef.current.set(iss.id, el);
                  }}
                  style={{
                    position: "absolute",
                    top: top ?? 0,
                    left: 0,
                    right: 0,
                    opacity: top === undefined ? 0 : 1,
                    transition: "top 200ms cubic-bezier(0.2, 0.8, 0.2, 1), outline 80ms",
                    outline: isActive ? `2px solid ${SEV_COLOR[iss.severity]}` : "none",
                    outlineOffset: 2,
                    borderRadius: "var(--r-md)",
                  }}
                  onClick={() => jumpTo(iss.id)}
                >
                  <Bubble runId={runId} issue={iss} />
                </div>
              );
            })}
        </div>
      </div>

      {/* 未定位的 issues (evidence 找不到 / 重叠被丢) */}
      {built.unanchoredIssues.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <header
            style={{
              fontSize: 11,
              fontFamily: "var(--font-mono)",
              color: "var(--ink-3)",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              marginBottom: 10,
            }}
          >
            未在原文定位 · {built.unanchoredIssues.length}
          </header>
          <div className="panel" style={{ padding: "12px 20px" }}>
            {built.unanchoredIssues.map((iss) => (
              <div key={iss.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
                <Bubble runId={runId} issue={iss} compact />
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="muted-2" style={{ fontSize: 11, marginTop: 14, lineHeight: 1.6 }}>
        💡 文档视角:点高亮文字 → 右侧批注亮起;点批注 → 滚到对应原句。
      </p>
    </div>
  );
}

/* ============ 单个批注气泡 ============ */

function Bubble({ runId, issue, compact }: { runId: string; issue: Issue; compact?: boolean }) {
  const [copied, setCopied] = React.useState(false);
  const [marked, setMarked] = React.useState(false);

  async function copySuggestion(e: React.MouseEvent): Promise<void> {
    e.stopPropagation();
    if (!issue.suggestion) return;
    try {
      await navigator.clipboard.writeText(issue.suggestion);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch { /* noop */ }
  }

  async function markFp(e: React.MouseEvent): Promise<void> {
    e.stopPropagation();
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
        background: "var(--panel)",
        border: `1px solid var(--line)`,
        borderLeft: `3px solid ${SEV_COLOR[issue.severity]}`,
        borderRadius: "var(--r-md)",
        padding: compact ? "8px 12px" : "10px 14px",
        boxShadow: compact ? "none" : "0 1px 2px oklch(0 0 0 / 0.03)",
        opacity: marked ? 0.45 : 1,
        cursor: "pointer",
      }}
    >
      <header style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
        <span
          style={{
            fontSize: 9.5,
            fontFamily: "var(--font-mono)",
            fontWeight: 600,
            letterSpacing: "0.04em",
            padding: "1px 5px",
            borderRadius: 3,
            color: SEV_COLOR[issue.severity],
            background: SEV_BG[issue.severity],
          }}
        >
          {SEV_LABEL[issue.severity]} · {issue.detector.split("_")[0]}
        </span>
        <span className="muted-2" style={{ fontSize: 10.5, marginLeft: "auto" }}>
          §{issue.affected_seqs?.[0] ?? "—"}
        </span>
      </header>
      <div
        style={{
          fontSize: 12,
          color: "var(--ink-2)",
          lineHeight: 1.5,
          marginBottom: issue.suggestion ? 6 : 0,
        }}
      >
        {issue.message}
      </div>
      {issue.suggestion && (
        <div
          style={{
            padding: "6px 8px",
            background: "var(--accent-soft)",
            border: "1px solid var(--accent-line)",
            borderRadius: "var(--r)",
            fontSize: 11.5,
            color: "var(--ink)",
            lineHeight: 1.5,
            display: "flex",
            gap: 6,
            alignItems: "flex-start",
          }}
        >
          <span style={{ flexShrink: 0, color: "var(--ink-3)" }}>💡</span>
          <div style={{ flex: 1, minWidth: 0 }}>{issue.suggestion}</div>
          <button
            type="button"
            onClick={copySuggestion}
            style={{
              flexShrink: 0,
              background: "transparent",
              border: 0,
              cursor: "pointer",
              fontSize: 10,
              color: copied ? "var(--ok)" : "var(--ink-3)",
              padding: "2px 4px",
            }}
            title="复制建议"
          >
            {copied ? "✓" : "📋"}
          </button>
        </div>
      )}
      {!compact && (
        <button
          type="button"
          onClick={markFp}
          disabled={marked}
          style={{
            marginTop: 6,
            background: "transparent",
            border: 0,
            color: marked ? "var(--ink-3)" : "var(--ink-3)",
            fontSize: 10.5,
            cursor: marked ? "default" : "pointer",
            padding: 0,
          }}
          title="此 issue 是误报"
        >
          {marked ? "已标误报 ✓" : "标为误报"}
        </button>
      )}
    </div>
  );
}
