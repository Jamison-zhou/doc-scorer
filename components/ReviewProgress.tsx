"use client";

import type { ProposalReview } from "@/lib/types";

interface Props {
  reviews: Map<number, ProposalReview>;
  totalProposals: number;
  onAcceptRemaining: () => void; // 一键采纳所有 pending
}

export default function ReviewProgress({ reviews, totalProposals, onAcceptRemaining }: Props) {
  if (totalProposals === 0) {
    return (
      <div className="px-5 py-3 border border-rule bg-surface-2 mb-6">
        <span className="text-sm text-ink">
          ✓ 本文档无需合议，可直接下载。
        </span>
      </div>
    );
  }

  let pending = 0;
  let accepted = 0;
  let edited = 0;
  let rejected = 0;
  reviews.forEach((r) => {
    if (r.status === "pending") pending++;
    else if (r.status === "accepted") accepted++;
    else if (r.status === "edited") edited++;
    else if (r.status === "rejected") rejected++;
  });

  const reviewed = accepted + edited + rejected;
  const hasReviewedAtLeastOne = reviewed > 0;

  return (
    <div className="px-5 py-3 border border-rule bg-surface-2 mb-6 flex items-center justify-between gap-4">
      <div className="text-sm text-ink-soft">
        已合议 <span className="num font-medium text-ink">{reviewed}</span>
        <span className="text-ink-mute"> / {totalProposals}</span>
        {pending > 0 && (
          <span className="ml-3 inline-flex items-center gap-1 text-accent">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-accent" />
            待合议 <span className="num">{pending}</span>
          </span>
        )}
        {rejected > 0 && (
          <span className="ml-3 text-ink-mute">已拒绝 <span className="num">{rejected}</span></span>
        )}
      </div>

      {hasReviewedAtLeastOne && pending > 0 && (
        <button
          type="button"
          onClick={onAcceptRemaining}
          className="text-xs text-ink-mute hover:text-accent transition-colors duration-150"
          title="把剩余 pending 全部标为采纳 AI 版"
        >
          一键采纳剩余 {pending} 条
        </button>
      )}
    </div>
  );
}
