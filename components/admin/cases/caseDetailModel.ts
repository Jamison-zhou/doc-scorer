import type { CaseData, Outcome } from "./caseDetailTypes";

export const OUTCOME_LABEL: Record<Outcome, string> = {
  draft: "待复盘",
  standard: "已用标准模块",
  custom: "大量定制",
  failed: "失败 / 被否",
};

export const OUTCOME_COLOR: Record<Outcome, string> = {
  draft: "var(--ink-3)",
  standard: "var(--ok)",
  custom: "var(--warn)",
  failed: "var(--high)",
};

export const OUTCOMES: Outcome[] = ["draft", "standard", "custom", "failed"];

export function relativeTime(isoStr: string, nowMs = Date.now()): string {
  const diff = nowMs - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "刚刚";
  if (mins < 60) return `${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  const months = Math.floor(days / 30);
  return `${months} 个月前`;
}

export function isReviewDirty(
  data: Pick<CaseData, "outcome" | "outcome_note" | "standard_module">,
  draft: { outcome: Outcome; note: string; moduleId: string | null },
): boolean {
  return (
    draft.outcome !== data.outcome ||
    draft.note !== (data.outcome_note ?? "") ||
    draft.moduleId !== (data.standard_module?.id ?? null)
  );
}
