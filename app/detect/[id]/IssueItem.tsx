"use client";

/**
 * IssueItem —— 报告页单条 issue(P4 W4)
 *
 * 设计(brief Q1A 决策):
 *  - 30 秒任务 = 找到改写建议 + copy 走
 *  - suggestion 最 prominent(独立块 + 复制按钮)
 *  - evidence 默认折叠(brief Open Q decision:显示前 30 字 + "查看证据" → 展开)
 *  - "标误报" optimistic UI(立刻 strikethrough,失败回滚)
 *
 * 复用 W1:DetectorBadge / SeverityBadge / Button / useToast
 */

import * as React from "react";
import { Button, DetectorBadge, SeverityBadge, useToast } from "@/components/ui";
import type { Issue } from "@/lib/domain/types";

interface IssueItemProps {
  runId: string;
  issue: Issue;
}

const EVIDENCE_PREVIEW_LEN = 30;

export function IssueItem({ runId, issue }: IssueItemProps) {
  const toast = useToast();
  const [marked, setMarked] = React.useState(false); // optimistic
  const [marking, setMarking] = React.useState(false);
  const [showEvidence, setShowEvidence] = React.useState(false);

  const evidencePreview = issue.evidence.length > EVIDENCE_PREVIEW_LEN;

  async function copySuggestion() {
    if (!issue.suggestion) return;
    try {
      await navigator.clipboard.writeText(issue.suggestion);
      toast.show("已复制改写建议到剪贴板", "success");
    } catch {
      toast.show("复制失败,请手动选择", "error");
    }
  }

  async function markFalsePositive() {
    if (marked || marking) return;
    setMarking(true);
    setMarked(true); // optimistic
    try {
      const res = await fetch(`/api/detect/${runId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issueId: issue.id,
          isFalsePositive: true,
        }),
      });
      if (!res.ok) {
        setMarked(false); // 回滚
        toast.show("标记失败,请重试", "error");
        return;
      }
      toast.show("已标记为误报,管理员会复盘", "info");
    } catch {
      setMarked(false);
      toast.show("网络异常,请重试", "error");
    } finally {
      setMarking(false);
    }
  }

  return (
    <div
      className={[
        "py-5 border-b border-rule last:border-b-0",
        "transition-opacity duration-200 ease-out-quart",
        marked && "opacity-50",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* 头:severity 圆点 + detector + affected_seqs(可选) */}
      <div className="flex items-center justify-between gap-4 mb-2.5">
        <div className="flex items-center gap-3">
          <SeverityBadge level={issue.severity} showLabel={false} />
          <DetectorBadge detector={issue.detector} />
          {issue.affected_seqs.length > 1 && (
            <span className="text-xs text-ink-mute font-mono" data-tabular>
              影响需求 {issue.affected_seqs.join(", ")}
            </span>
          )}
        </div>
        {!marked && (
          <button
            type="button"
            onClick={markFalsePositive}
            disabled={marking}
            className="text-xs text-ink-mute hover:text-bad transition-colors duration-150 ease-out-quart disabled:opacity-50"
          >
            标为误报
          </button>
        )}
        {marked && <span className="text-xs text-ink-mute">已标误报</span>}
      </div>

      {/* message */}
      <p
        className={[
          "text-sm font-medium tracking-tight leading-relaxed",
          marked ? "text-ink-mute line-through" : "text-ink",
        ].join(" ")}
      >
        {issue.message}
      </p>

      {/* evidence 默认折叠 */}
      {issue.evidence && (
        <div className="mt-3">
          <div className="text-xs font-medium text-ink-soft mb-1.5">证据</div>
          <div className="bg-surface-2 border border-rule rounded-md px-3 py-2 font-mono text-xs text-ink-soft leading-relaxed">
            {showEvidence || !evidencePreview ? (
              <span className="whitespace-pre-wrap break-words">{issue.evidence}</span>
            ) : (
              <>
                <span className="whitespace-pre-wrap break-words">
                  {issue.evidence.slice(0, EVIDENCE_PREVIEW_LEN)}…
                </span>
                <button
                  type="button"
                  onClick={() => setShowEvidence(true)}
                  className="ml-2 text-ink hover:underline font-sans"
                >
                  查看证据
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* suggestion(最 prominent — brief Primary User Action) */}
      {issue.suggestion && (
        <div className="mt-3">
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-xs font-medium text-ink-soft">改写建议</div>
            <Button variant="secondary" size="sm" onClick={copySuggestion}>
              复制
            </Button>
          </div>
          <div
            className={[
              "border rounded-md px-3 py-2.5 text-sm leading-relaxed",
              marked ? "border-rule bg-surface-2 text-ink-mute" : "border-ink/15 bg-surface text-ink",
            ].join(" ")}
          >
            {issue.suggestion}
          </div>
        </div>
      )}
    </div>
  );
}
