import type { DetectionReport, Issue } from "@/lib/domain/types";

export function fmtFull(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function allIssues(report: DetectionReport): Issue[] {
  const seen = new Map<string, Issue>();
  const push = (issue: Issue) => {
    if (!seen.has(issue.id)) seen.set(issue.id, issue);
  };
  report.global_warnings.forEach(push);
  report.requirement_groups.forEach((group) => group.issues.forEach(push));
  return Array.from(seen.values());
}

export function extractGradeFromHolistic(closing: string | undefined | null): string | null {
  if (!closing) return null;
  const match = closing.match(/评级\s*([A-D][+−\-]?)\s*级/);
  return match ? match[1] : null;
}
