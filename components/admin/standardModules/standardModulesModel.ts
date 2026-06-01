import type { CandidateRow, ModuleRow, ModuleSortKey, PatternStatus, SortDir } from "./standardModulesTypes";

export const STATUS_LABEL: Record<PatternStatus, string> = {
  pending: "待审核",
  promoted: "已晋升",
  rejected: "已拒绝",
};

export const STATUS_TAG_CLASS: Record<PatternStatus, string> = {
  pending: "at-tag-mid",
  promoted: "at-tag-ok",
  rejected: "at-tag-q",
};

const SIX_MONTHS_MS = 6 * 30 * 24 * 60 * 60 * 1000;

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

export function isLowUsage(module: ModuleRow, nowMs = Date.now()): boolean {
  if (module.usage_count >= 3) return false;
  if (!module.last_used_at) return true;
  return nowMs - new Date(module.last_used_at).getTime() > SIX_MONTHS_MS;
}

export function countActiveModules(modules: ModuleRow[]): number {
  return modules.filter((module) => module.is_active).length;
}

export function countPendingCandidates(candidates: CandidateRow[]): number {
  return candidates.filter((candidate) => candidate.status === "pending").length;
}

export function sortModules(
  modules: ModuleRow[],
  sortKey: ModuleSortKey,
  sortDir: SortDir,
): ModuleRow[] {
  return [...modules].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "usage_count") {
      cmp = a.usage_count - b.usage_count;
    } else {
      cmp = new Date(a.promoted_at).getTime() - new Date(b.promoted_at).getTime();
    }
    return sortDir === "desc" ? -cmp : cmp;
  });
}
