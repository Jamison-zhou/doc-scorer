import { buildIssueDiff } from "@/lib/domain/issueDiff";
import type { HolisticReviewReport, ReviewItem } from "@/lib/domain/detectors/d0_holisticReview";
import type { DetectionReport, Issue } from "@/lib/domain/types";

export type DiffTag = "resolved" | "unchanged" | "new";
export type CompareFilter = DiffTag | "all";

export interface TaggedIssue {
  issue: Issue;
  tag: DiffTag;
}

export interface TaggedHolisticItem {
  theme: string;
  item: ReviewItem;
  tag: DiffTag;
}

export function buildTaggedIssueDiff(
  oldReport: DetectionReport,
  newReport: DetectionReport,
): TaggedIssue[] {
  const diff = buildIssueDiff(oldReport, newReport);
  return [
    ...diff.resolved.map((issue) => ({ issue, tag: "resolved" as const })),
    ...diff.unchanged.map((issue) => ({ issue, tag: "unchanged" as const })),
    ...diff.introduced.map((issue) => ({ issue, tag: "new" as const })),
  ];
}

export function holisticItemKey(theme: string, item: ReviewItem): string {
  return [
    theme,
    item.severity ?? "low",
    item.title.slice(0, 80),
    (item.evidence ?? "").slice(0, 60),
  ].join("|");
}

function flattenHolisticItems(report: HolisticReviewReport): Array<{ theme: string; item: ReviewItem }> {
  return report.themes.flatMap((theme) =>
    theme.items.map((item) => ({ theme: theme.title, item })),
  );
}

export function buildHolisticDiff(
  oldReport: HolisticReviewReport,
  newReport: HolisticReviewReport,
): TaggedHolisticItem[] {
  const allOld = flattenHolisticItems(oldReport);
  const allNew = flattenHolisticItems(newReport);
  const oldKeys = new Set(allOld.map(({ theme, item }) => holisticItemKey(theme, item)));
  const newKeys = new Set(allNew.map(({ theme, item }) => holisticItemKey(theme, item)));
  const result: TaggedHolisticItem[] = [];

  for (const row of allOld) {
    if (!newKeys.has(holisticItemKey(row.theme, row.item))) {
      result.push({ ...row, tag: "resolved" });
    }
  }
  for (const row of allNew) {
    if (oldKeys.has(holisticItemKey(row.theme, row.item))) {
      result.push({ ...row, tag: "unchanged" });
    }
  }
  for (const row of allNew) {
    if (!oldKeys.has(holisticItemKey(row.theme, row.item))) {
      result.push({ ...row, tag: "new" });
    }
  }

  return result;
}

export function countHolisticItems(report?: HolisticReviewReport | null): number {
  return report?.themes.reduce((count, theme) => count + theme.items.length, 0) ?? 0;
}

export function hasHolisticCompareMode(
  currentHolistic?: HolisticReviewReport | null,
  compareHolistic?: HolisticReviewReport | null,
): boolean {
  return countHolisticItems(currentHolistic) > 0 || countHolisticItems(compareHolistic) > 0;
}

export function getVisibleCompareRows<T extends { tag: DiffTag }>(
  rows: T[],
  filter: CompareFilter,
): T[] {
  return filter === "all" ? rows : rows.filter((row) => row.tag === filter);
}

export function countCompareRowsByTag<T extends { tag: DiffTag }>(
  rows: T[],
): Record<DiffTag, number> {
  return {
    resolved: rows.filter((row) => row.tag === "resolved").length,
    unchanged: rows.filter((row) => row.tag === "unchanged").length,
    new: rows.filter((row) => row.tag === "new").length,
  };
}

export function orderCompareRows<T extends { tag: DiffTag }>(rows: T[]): T[] {
  const order: Record<DiffTag, number> = { new: 0, unchanged: 1, resolved: 2 };
  return [...rows].sort((a, b) => order[a.tag] - order[b.tag]);
}

export function formatCompareDate(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
