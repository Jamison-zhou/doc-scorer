import type { VerificationIssueResult } from "@/lib/domain/verificationTypes";

export function fmtFull(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function sevColor(sev: "high" | "mid" | "low"): string {
  if (sev === "high") return "var(--high)";
  if (sev === "mid") return "oklch(0.55 0.14 80)";
  return "var(--ink-mute, var(--ink-3))";
}

export function sevSoftBg(sev: "high" | "mid" | "low"): string {
  if (sev === "high") return "var(--high-soft)";
  if (sev === "mid") return "var(--mid-soft)";
  return "var(--low-soft)";
}

export function sevLabel(sev: "high" | "mid" | "low"): string {
  if (sev === "high") return "HIGH";
  if (sev === "mid") return "MID";
  return "LOW";
}

export function calculateAdoptionPct(
  adoptionRate: number | null | undefined,
  resolvedCount: number,
  totalIssues: number,
): number {
  if (adoptionRate !== null && adoptionRate !== undefined) {
    return Math.round(adoptionRate * 100);
  }
  return totalIssues > 0 ? Math.round((resolvedCount / totalIssues) * 100) : 0;
}

export function splitVerificationIssues(issues: VerificationIssueResult[]): {
  resolvedItems: VerificationIssueResult[];
  persistsItems: VerificationIssueResult[];
  cantTellItems: VerificationIssueResult[];
} {
  return {
    resolvedItems: issues.filter((issue) => issue.status === "resolved"),
    persistsItems: issues.filter((issue) => issue.status === "persists"),
    cantTellItems: issues.filter((issue) => issue.status === "cant_tell"),
  };
}

export function getReviewSuggestionStats(issues: VerificationIssueResult[]): {
  cantTellCount: number;
  cantTellRatio: number;
  shouldSuggestReview: boolean;
} {
  const cantTellCount = issues.filter((issue) => issue.status === "cant_tell").length;
  const cantTellRatio = issues.length > 0 ? cantTellCount / issues.length : 0;
  return {
    cantTellCount,
    cantTellRatio,
    shouldSuggestReview: cantTellRatio >= 0.4,
  };
}

export function gradeColor(runGrade: string | null | undefined): string {
  if (runGrade === "A") return "oklch(0.55 0.12 175)";
  if (runGrade === "B") return "oklch(0.55 0.14 60)";
  if (runGrade === "D") return "oklch(0.42 0.18 30)";
  return "var(--terra)";
}
