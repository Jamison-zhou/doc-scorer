import type { DetectionReport } from "./types";

export function reportHasEligibleRequirementForArchive(report: DetectionReport): boolean {
  const groups = report.requirement_groups ?? [];
  if (groups.length === 0) {
    return (report.meta?.severity_counts?.high ?? 0) === 0;
  }
  return groups.some((g) => (g.severity_counts?.high ?? 0) === 0);
}

export function autoArchiveCaseTitle(projectName: string, requirementLabel: string): string {
  const t = `${projectName.trim()} · ${requirementLabel.trim()}`.replace(/\s+/g, " ");
  return t.length > 320 ? `${t.slice(0, 317)}...` : t;
}
