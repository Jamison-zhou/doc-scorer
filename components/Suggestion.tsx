"use client";

import { useState } from "react";
import type { Issue, IssueType } from "@/lib/types";

const priorityMeta: Record<string, { dot: string; label: string; tone: string }> = {
  高: { dot: "oklch(0.50 0.18 30)", label: "关键", tone: "oklch(0.45 0.16 30)" },
  中: { dot: "oklch(0.62 0.13 75)", label: "中等", tone: "oklch(0.50 0.13 75)" },
  低: { dot: "oklch(0.55 0.06 60)", label: "可选", tone: "oklch(0.50 0.04 60)" },
};

const typeLabel: Record<IssueType, string> = {
  ambiguity: "歧义",
  missing_rule: "缺失规则",
  dev_question: "开发必问",
  global: "全局",
};

function CopyIcon({ ok }: { ok: boolean }) {
  return ok ? (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  ) : (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="9" width="11" height="11" rx="1.5" />
      <path d="M5 15V5a1 1 0 0 1 1-1h10" />
    </svg>
  );
}

export default function Suggestion({
  data,
  index,
  onSeqClick,
}: {
  data: Issue;
  index: number;
  onSeqClick?: (seq: number) => void;
}) {
  const [copied, setCopied] = useState(false);
  const meta = priorityMeta[data.priority] ?? priorityMeta["低"];
  const hasRewrite = !!data.rewrite?.trim();

  const onCopy = async () => {
    if (!hasRewrite) return;
    try {
      await navigator.clipboard.writeText(data.rewrite);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* noop */
    }
  };

  return (
    <article className="group grid grid-cols-[2.5rem_1fr_auto] gap-x-5 gap-y-2 py-6 border-b border-rule last:border-b-0">
      {/* index */}
      <div className="text-xs num text-ink-mute pt-0.5 col-start-1 row-start-1">
        {String(index + 1).padStart(2, "0")}
      </div>

      {/* priority badge + type + seq link */}
      <div className="col-start-2 row-start-1 flex items-center gap-2 flex-wrap">
        <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: meta.dot }} aria-hidden />
        <span className="text-xs font-medium" style={{ color: meta.tone }}>
          {meta.label}
        </span>
        <span className="text-xs text-ink-faint">· {typeLabel[data.type]}</span>
        <span className="text-xs text-ink-mute">
          ·{" "}
          {data.seq === 0 || data.type === "global" ? (
            "全局问题"
          ) : (
            <button
              type="button"
              onClick={() => onSeqClick?.(data.seq)}
              className="hover:text-accent transition-colors duration-150 cursor-pointer"
            >
              → 需求 {String(data.seq).padStart(2, "0")}
            </button>
          )}
        </span>
      </div>

      {/* copy button — disabled visually when no rewrite */}
      {hasRewrite ? (
        <button
          type="button"
          onClick={onCopy}
          className={`col-start-3 row-start-1 inline-flex items-center gap-1.5 text-xs transition-colors duration-150 ${
            copied ? "text-ok" : "text-ink-mute hover:text-accent"
          }`}
          aria-label="复制改写文本"
        >
          <CopyIcon ok={copied} />
          <span>{copied ? "已复制" : "复制改写"}</span>
        </button>
      ) : (
        <span className="col-start-3 row-start-1 text-xs text-ink-faint italic">需追问</span>
      )}

      {/* problem (always) + rewrite (when present) */}
      <div className="col-start-2 col-span-2 row-start-2 grid grid-cols-1 sm:grid-cols-[5rem_1fr] gap-y-3 gap-x-5 mt-1">
        {data.quote && (
          <>
            <div className="text-xs uppercase tracking-wider text-ink-faint pt-0.5">原文</div>
            <p className="text-sm text-ink-soft leading-relaxed font-mono">「{data.quote}」</p>
          </>
        )}

        <div className="text-xs uppercase tracking-wider text-ink-faint pt-0.5">问题</div>
        <p className="text-sm text-ink-soft leading-relaxed">{data.problem}</p>

        {hasRewrite && (
          <>
            <div className="text-xs uppercase tracking-wider text-accent pt-0.5">改为</div>
            <p className="text-sm text-ink leading-relaxed">{data.rewrite}</p>
          </>
        )}
      </div>
    </article>
  );
}
