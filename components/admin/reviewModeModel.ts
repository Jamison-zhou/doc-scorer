export type ReviewOutcome = "standard" | "custom" | "failed";

export interface ReviewRequirementRun {
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  total_issues: number | null;
}

export const REVIEW_OUTCOME_LABEL: Record<ReviewOutcome, string> = {
  standard: "已用标准模块",
  custom: "大量定制",
  failed: "失败 / 被否",
};

export const REVIEW_OUTCOME_OPTIONS: { value: ReviewOutcome; label: string; shortcut: string }[] = [
  { value: "standard", label: REVIEW_OUTCOME_LABEL.standard, shortcut: "1" },
  { value: "custom", label: REVIEW_OUTCOME_LABEL.custom, shortcut: "2" },
  { value: "failed", label: REVIEW_OUTCOME_LABEL.failed, shortcut: "3" },
];

export function getReviewModeIssueChips(run: ReviewRequirementRun) {
  return [
    { label: "高", n: run.high_count ?? 0, color: "var(--high)" },
    { label: "中", n: run.mid_count ?? 0, color: "var(--warn)" },
    { label: "低", n: run.low_count ?? 0, color: "var(--ink-3)" },
    { label: "共", n: run.total_issues ?? 0, color: "var(--ink-2)" },
  ];
}

export function buildReviewModePatch(
  outcome: ReviewOutcome,
  note: string,
  moduleId: string | null,
) {
  return {
    outcome,
    outcome_note: note.trim() || undefined,
    standard_module_id: moduleId,
  };
}

export type ReviewModeKeyAction =
  | { type: "save"; preventDefault: true }
  | { type: "skip"; preventDefault: true }
  | { type: "previous"; preventDefault: true }
  | { type: "close" }
  | { type: "outcome"; outcome: ReviewOutcome };

export function getReviewModeKeyAction(key: string, targetTagName: string | undefined): ReviewModeKeyAction | null {
  const tag = targetTagName?.toUpperCase();
  const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "SELECT";

  if (key === "Escape") return { type: "close" };
  if (inInput) return null;
  if (key === "Enter") return { type: "save", preventDefault: true };
  if (key === " " || key === "ArrowRight") return { type: "skip", preventDefault: true };
  if (key === "ArrowLeft") return { type: "previous", preventDefault: true };
  if (key === "1") return { type: "outcome", outcome: "standard" };
  if (key === "2") return { type: "outcome", outcome: "custom" };
  if (key === "3") return { type: "outcome", outcome: "failed" };
  return null;
}
