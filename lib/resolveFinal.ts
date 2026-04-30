// 内联 type stub（Task 2 完成后改为从 ./types import）
// TODO Task 2: 删除这些 stub，import 真类型
type Requirement = { seq: number; name: string; platforms: string[]; description: string; reason?: string };
type RequirementProposal = { seq: number; proposed: { name: string; description: string; reason: string }; related_issue_ids: number[]; notes: string };
type ProposalReview = { seq: number; status: "pending" | "accepted" | "edited" | "rejected"; finalContent?: { name: string; description: string; reason: string } };

export interface ResolveResult {
  requirements: Requirement[];
  warnings: string[];
}

export function resolveFinal(
  origReqs: Requirement[],
  proposals: RequirementProposal[],
  reviews: Map<number, ProposalReview>,
): ResolveResult {
  const warnings: string[] = [];

  const requirements = origReqs.map((r) => {
    const review = reviews.get(r.seq);

    if (!review || review.status === "pending" || review.status === "rejected") {
      return r;
    }

    if (review.status === "edited") {
      if (!review.finalContent) {
        warnings.push(`req#${r.seq} status=edited 但 finalContent 缺失，回退原文（违反不变量）`);
        return r;
      }
      return { ...r, ...review.finalContent };
    }

    if (review.status === "accepted") {
      const p = proposals.find((p) => p.seq === r.seq);
      if (!p) {
        warnings.push(`req#${r.seq} status=accepted 但找不到对应 proposal（invariant violated）`);
        return r;
      }
      return { ...r, ...p.proposed };
    }

    return r;
  });

  return { requirements, warnings };
}
