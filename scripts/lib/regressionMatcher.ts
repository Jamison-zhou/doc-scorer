// scripts/lib/regressionMatcher.ts
import type { DetectionReport, DetectorId, Issue } from "@/lib/domain/types";

export interface ExpectedSpec {
  sample: string;
  version: string;
  established_at: string;
  established_by: string;
  min_issues_must_hit: Array<{
    detector: DetectorId;
    affected_seq?: number;
    evidence_substring?: string;
  }>;
  must_not_hit: Array<{
    detector: DetectorId;
    affected_seq?: number;
    reason?: string;
  }>;
  tolerable_total_range: [number, number];
}

export interface MatchResult {
  sample: string;
  passed: boolean;
  must_hit_rate: number;
  total_issues: number;
  total_in_range: boolean;
  violations: string[];
}

function flatten(report: DetectionReport): Issue[] {
  return [
    ...report.global_warnings,
    ...report.requirement_groups.flatMap((g) => g.issues),
  ];
}

function issueMatchesRule(
  issue: Issue,
  rule: { detector: DetectorId; affected_seq?: number; evidence_substring?: string }
): boolean {
  if (issue.detector !== rule.detector) return false;
  if (rule.affected_seq !== undefined && !issue.affected_seqs.includes(rule.affected_seq)) {
    return false;
  }
  if (rule.evidence_substring !== undefined && !issue.evidence.includes(rule.evidence_substring)) {
    return false;
  }
  return true;
}

export function matchExpected(report: DetectionReport, exp: ExpectedSpec): MatchResult {
  const all = flatten(report);
  const violations: string[] = [];

  let hits = 0;
  for (const rule of exp.min_issues_must_hit) {
    if (all.some((i) => issueMatchesRule(i, rule))) {
      hits++;
    } else {
      violations.push(
        `must_hit miss: detector=${rule.detector} affected_seq=${rule.affected_seq ?? "*"} evidence~="${rule.evidence_substring ?? "*"}"`
      );
    }
  }
  const must_hit_rate = exp.min_issues_must_hit.length > 0
    ? hits / exp.min_issues_must_hit.length
    : 1.0;

  for (const rule of exp.must_not_hit) {
    if (all.some((i) => issueMatchesRule(i, rule))) {
      violations.push(
        `must_not_hit violation: detector=${rule.detector} affected_seq=${rule.affected_seq ?? "*"} reason="${rule.reason ?? ""}"`
      );
    }
  }

  const total = all.length;
  const [lo, hi] = exp.tolerable_total_range;
  const total_in_range = total >= lo && total <= hi;
  if (!total_in_range) {
    violations.push(`total out of range: ${total} not in [${lo}, ${hi}]`);
  }

  // pass 标准:must_hit_rate >= 0.9 && 0 must_not_hit violations && total in range
  const must_not_hit_violations = violations.filter((v) => v.startsWith("must_not_hit")).length;
  const passed = must_hit_rate >= 0.9 && must_not_hit_violations === 0 && total_in_range;

  return {
    sample: exp.sample,
    passed,
    must_hit_rate,
    total_issues: total,
    total_in_range,
    violations,
  };
}
