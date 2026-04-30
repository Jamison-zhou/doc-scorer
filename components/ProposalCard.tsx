"use client";

import { useState } from "react";
import type { Requirement, RequirementProposal, ProposalReview, Issue } from "@/lib/types";

interface Props {
  requirement: Requirement;
  proposal: RequirementProposal | null;       // null = 该 requirement 无 issue / 兜底分支
  relatedIssues: Issue[];                      // 用于在卡里展示 issues 列表
  review: ProposalReview;                       // 必有，至少 status=pending
  onChange: (next: ProposalReview) => void;
}

const STATUS_META: Record<ProposalReview["status"], { dot: string; label: string }> = {
  pending: { dot: "oklch(0.50 0.16 45)", label: "待合议" },
  accepted: { dot: "oklch(0.52 0.10 145)", label: "已采纳" },
  edited: { dot: "oklch(0.55 0.13 240)", label: "已修改" },
  rejected: { dot: "oklch(0.62 0.008 60)", label: "已拒绝" },
};

export default function ProposalCard({ requirement, proposal, relatedIssues, review, onChange }: Props) {
  const [editMode, setEditMode] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftReason, setDraftReason] = useState("");

  // 兜底：proposal 缺失（违反契约 §3.3.1 #2）
  if (!proposal) {
    return (
      <article className="border border-rule px-5 py-4 mb-4">
        <div className="flex items-baseline justify-between mb-2">
          <h3 className="text-base font-medium">
            <span className="text-ink-mute mr-2 num">{String(requirement.seq).padStart(2, "0")}</span>
            {requirement.name}
          </h3>
          <span className="text-xs text-ink-mute italic">无可合议项</span>
        </div>
        <p className="text-sm text-ink-soft leading-relaxed mb-1">{requirement.description}</p>
        {requirement.reason && (
          <p className="text-sm text-ink-mute leading-relaxed">
            <span className="text-ink-faint mr-1">背景</span>
            {requirement.reason}
          </p>
        )}
        <p className="text-xs text-ink-faint mt-2">AI 未对此条给出改写建议。</p>
      </article>
    );
  }

  const meta = STATUS_META[review.status];
  const isPending = review.status === "pending";

  const startEdit = () => {
    const cur =
      review.status === "edited" && review.finalContent
        ? review.finalContent
        : proposal.proposed;
    setDraftName(cur.name);
    setDraftDesc(cur.description);
    setDraftReason(cur.reason);
    onChange({
      ...review,
      preEditSnapshot: { status: review.status, finalContent: review.finalContent },
    });
    setEditMode(true);
  };

  const cancelEdit = () => {
    if (review.preEditSnapshot) {
      onChange({
        seq: review.seq,
        status: review.preEditSnapshot.status,
        finalContent: review.preEditSnapshot.finalContent,
      });
    }
    setEditMode(false);
  };

  const saveEdit = () => {
    onChange({
      seq: review.seq,
      status: "edited",
      finalContent: { name: draftName, description: draftDesc, reason: draftReason },
    });
    setEditMode(false);
  };

  const accept = () => {
    if (review.status === "edited" && review.finalContent) {
      const yes = window.confirm("切换到「采纳 AI 版」会丢弃你刚才编辑的内容，确定？");
      if (!yes) return;
    }
    onChange({ seq: review.seq, status: "accepted" });
  };

  const reject = () => {
    if (review.status === "edited" && review.finalContent) {
      const yes = window.confirm("切换到「拒绝保留原文」会丢弃你刚才编辑的内容，确定？");
      if (!yes) return;
    }
    onChange({ seq: review.seq, status: "rejected" });
  };

  const copyAI = async () => {
    const content =
      review.status === "edited" && review.finalContent
        ? review.finalContent
        : proposal.proposed;
    const text = `【${content.name}】\n${content.description}\n\n背景：${content.reason}`;
    try {
      await navigator.clipboard.writeText(text);
      // eslint-disable-next-line no-console
      console.log(`[ProposalCard] 已复制 req#${review.seq}`);
    } catch {
      /* noop */
    }
  };

  return (
    <article
      className={`border ${isPending ? "border-l-2 border-l-accent border-y-rule border-r-rule" : "border-rule"} px-5 py-4 mb-4`}
    >
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="text-base font-medium">
          <span className="text-ink-mute mr-2 num">{String(requirement.seq).padStart(2, "0")}</span>
          {requirement.name}
          {Array.isArray(requirement.platforms) &&
            requirement.platforms.map((p) => (
              <span key={p} className="text-xs text-ink-mute border border-rule px-1.5 py-0.5 ml-2">
                {p}
              </span>
            ))}
        </h3>
        <span className="flex items-center gap-3">
          <button
            type="button"
            onClick={copyAI}
            className="text-xs text-ink-mute hover:text-accent transition-colors duration-150"
            title="复制 AI 改写后的版本到剪贴板"
          >
            复制 AI 版
          </button>
          <span className="flex items-center gap-1.5 text-xs">
            <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: meta.dot }} />
            <span className="text-ink-soft">● {meta.label}</span>
          </span>
        </span>
      </div>

      {editMode ? (
        <div className="space-y-3">
          <input
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            className="w-full text-sm border border-rule px-3 py-2 focus:outline-none focus:border-ink"
            placeholder="标题"
          />
          <textarea
            value={draftDesc}
            onChange={(e) => setDraftDesc(e.target.value)}
            className="w-full h-32 text-sm border border-rule px-3 py-2 focus:outline-none focus:border-ink resize-none"
            placeholder="描述"
          />
          <textarea
            value={draftReason}
            onChange={(e) => setDraftReason(e.target.value)}
            className="w-full h-20 text-sm border border-rule px-3 py-2 focus:outline-none focus:border-ink resize-none"
            placeholder="业务背景"
          />
          <div className="flex justify-end gap-2">
            <button onClick={cancelEdit} className="text-xs text-ink-mute hover:text-ink px-3 h-7">
              取消
            </button>
            <button
              onClick={saveEdit}
              className="text-xs font-medium text-surface bg-ink hover:bg-accent px-3 h-7 transition-colors duration-150"
            >
              保存为合议结果
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div className="bg-surface-2 border border-rule px-3 py-2 text-sm">
              <div className="text-[10px] tracking-wider text-ink-faint mb-1">原文</div>
              <div className="text-ink-soft leading-relaxed">{requirement.description}</div>
              {requirement.reason && (
                <div className="text-xs text-ink-mute mt-2">
                  <span className="text-ink-faint mr-1">背景</span>
                  {requirement.reason}
                </div>
              )}
            </div>
            <div className="bg-accent-tint/40 border border-accent/30 px-3 py-2 text-sm">
              <div className="text-[10px] tracking-wider text-accent mb-1">AI 建议</div>
              <div className="text-ink leading-relaxed">
                {review.status === "edited" && review.finalContent
                  ? review.finalContent.description
                  : proposal.proposed.description}
              </div>
              {(review.status === "edited" ? review.finalContent?.reason : proposal.proposed.reason) && (
                <div className="text-xs text-ink-mute mt-2">
                  <span className="text-ink-faint mr-1">背景</span>
                  {review.status === "edited" ? review.finalContent?.reason : proposal.proposed.reason}
                </div>
              )}
            </div>
          </div>

          {relatedIssues.length > 0 && (
            <details className="mb-3">
              <summary className="text-xs text-ink-mute cursor-pointer hover:text-ink">
                关联 issues ({relatedIssues.length})
              </summary>
              <ul className="mt-2 space-y-1 text-xs">
                {relatedIssues.map((it, i) => (
                  <li key={i} className="text-ink-soft">
                    [{it.priority}] {it.problem}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {proposal.notes && (
            <div className="text-xs text-ink-soft px-3 py-2 mb-3 border-l-2 border-warn bg-warn/5">
              <span className="uppercase tracking-wider text-warn mr-2">备注</span>
              {proposal.notes}
            </div>
          )}

          <div className="flex gap-2 justify-end">
            <button
              onClick={accept}
              className={`text-xs h-7 px-3 transition-colors duration-150 ${
                review.status === "accepted"
                  ? "bg-ok/10 text-ok border border-ok"
                  : "border border-rule-strong text-ink hover:bg-surface-2"
              }`}
            >
              采纳 AI 版
            </button>
            <button
              onClick={startEdit}
              className={`text-xs h-7 px-3 border transition-colors duration-150 ${
                review.status === "edited"
                  ? "bg-ink/5 text-ink border-ink"
                  : "border-rule-strong text-ink hover:bg-surface-2"
              }`}
            >
              {review.status === "edited" ? "再编辑" : "改后采纳"}
            </button>
            <button
              onClick={reject}
              className={`text-xs h-7 px-3 transition-colors duration-150 ${
                review.status === "rejected"
                  ? "bg-ink-mute/10 text-ink-mute border border-ink-mute"
                  : "border border-rule-strong text-ink-mute hover:bg-surface-2"
              }`}
            >
              拒绝保留原文
            </button>
          </div>
        </>
      )}
    </article>
  );
}
