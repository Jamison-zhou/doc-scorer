export interface StandardsTopModuleLike {
  candidate: { reuse_count: number | null } | null;
}

export interface StandardsCandidateLike {
  reviewer: { name: string | null; email: string | null } | null;
}

export function calculateStandardsCoverageRate(totalCases: number, standardCases: number): number {
  return totalCases > 0 ? Math.round((standardCases / totalCases) * 100) : 0;
}

export function sortStandardsTopModules<T extends StandardsTopModuleLike>(modules: readonly T[]): T[] {
  return modules
    .slice()
    .sort((a, b) => (b.candidate?.reuse_count ?? 0) - (a.candidate?.reuse_count ?? 0));
}

export function getStandardsReuseCountLabel(module: StandardsTopModuleLike): number | "—" {
  return module.candidate?.reuse_count ?? "—";
}

export function getStandardsCandidateReviewerLabel(candidate: StandardsCandidateLike): string {
  return candidate.reviewer?.name ?? candidate.reviewer?.email ?? "系统导入";
}

export function shouldShowStandardsPendingOverflow(totalPending: number, visibleCount = 10): boolean {
  return totalPending > visibleCount;
}
