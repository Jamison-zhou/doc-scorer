import { describe, it, expect } from "vitest";
import { matchExpected } from "./regressionMatcher";
import type { ExpectedSpec } from "./regressionMatcher";
import type { DetectionReport } from "@/lib/domain/types";

const expected: ExpectedSpec = {
  sample: "test.docx",
  version: "v1.0",
  established_at: "2026-05-15T10:00:00Z",
  established_by: "tester@x.com",
  min_issues_must_hit: [
    { detector: "D1_numeric_consistency", affected_seq: 4, evidence_substring: "200" },
    { detector: "D5_boundary_handling", affected_seq: 4 },
    { detector: "D2_term_drift", evidence_substring: "用户类别" },
  ],
  must_not_hit: [
    { detector: "D4_vague_word", affected_seq: 9, reason: "seq=9 无模糊词" },
  ],
  tolerable_total_range: [18, 28] as [number, number],
};

const baseReport = (issues: DetectionReport["global_warnings"]): DetectionReport => ({
  project_name: "p",
  global_warnings: issues.filter((i) => i.scope === "cross"),
  requirement_groups: [
    {
      seq: 4,
      name: "",
      issues: issues.filter((i) => i.scope === "single" && i.affected_seqs.includes(4)),
      severity_counts: { high: 0, mid: 0, low: 0 },
    },
    {
      seq: 9,
      name: "",
      issues: issues.filter((i) => i.scope === "single" && i.affected_seqs.includes(9)),
      severity_counts: { high: 0, mid: 0, low: 0 },
    },
  ],
  meta: {
    total_issues: issues.length,
    severity_counts: { high: 0, mid: 0, low: 0 },
    elapsed_ms: 0,
    llm_calls: 0,
    detector_versions: {} as never,
  },
});

describe("matchExpected", () => {
  it("全部 must_hit 命中 + 0 must_not_hit + 总数在区间 → pass", () => {
    const issues = [
      { id: "1", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [4], evidence: "前面 200 后面", message: "" },
      { id: "2", detector: "D5_boundary_handling", severity: "high", scope: "single", affected_seqs: [4], evidence: "", message: "" },
      { id: "3", detector: "D2_term_drift", severity: "mid", scope: "cross", affected_seqs: [3, 7], evidence: "用户类别 vs 人员类别", message: "" },
    ] as never;
    // 凑够 tolerable_total_range[0] = 18
    const padding = Array.from({ length: 18 - 3 }, (_, i) => ({
      id: `pad${i}`, detector: "D10_empty_reason", severity: "low", scope: "single",
      affected_seqs: [4], evidence: "", message: "",
    } as never));
    const report = baseReport([...issues, ...padding]);
    const r = matchExpected(report, expected);
    expect(r.passed).toBe(true);
    expect(r.must_hit_rate).toBe(1.0);
    expect(r.violations).toHaveLength(0);
  });

  it("缺一条 must_hit → 命中率 < 1", () => {
    const issues = [
      { id: "1", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [4], evidence: "200", message: "" },
      { id: "2", detector: "D5_boundary_handling", severity: "high", scope: "single", affected_seqs: [4], evidence: "", message: "" },
      // 缺 D2
    ] as never;
    const padding = Array.from({ length: 18 - 2 }, (_, i) => ({
      id: `p${i}`, detector: "D10_empty_reason", severity: "low", scope: "single",
      affected_seqs: [4], evidence: "", message: "",
    } as never));
    const report = baseReport([...issues, ...padding]);
    const r = matchExpected(report, expected);
    expect(r.must_hit_rate).toBeCloseTo(2 / 3, 2);
    expect(r.violations.some((v) => v.includes("D2_term_drift"))).toBe(true);
  });

  it("命中 must_not_hit → 失败", () => {
    const issues = [
      { id: "x", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [9], evidence: "", message: "" },
    ] as never;
    const padding = Array.from({ length: 18 - 1 + 3 }, (_, i) => ({
      id: `p${i}`, detector: i < 1 ? "D1_numeric_consistency" : "D5_boundary_handling",
      severity: "high", scope: "single", affected_seqs: [4],
      evidence: i === 0 ? "200" : "", message: "",
    } as never));
    const cross = { id: "c", detector: "D2_term_drift", severity: "mid", scope: "cross", affected_seqs: [3, 7], evidence: "用户类别 / 人员类别", message: "" };
    const report = baseReport([...issues, ...padding, cross as never]);
    const r = matchExpected(report, expected);
    expect(r.passed).toBe(false);
    expect(r.violations.some((v) => v.includes("must_not_hit"))).toBe(true);
  });

  it("总数超出 tolerable_total_range → 失败", () => {
    const report = baseReport([] as never);  // 0 < 18 → 失败
    const r = matchExpected(report, expected);
    expect(r.passed).toBe(false);
    expect(r.violations.some((v) => v.includes("total"))).toBe(true);
  });

  it("evidence_substring 比对(string contains)", () => {
    const issues = [{
      id: "1", detector: "D1_numeric_consistency", severity: "high", scope: "single",
      affected_seqs: [4], evidence: "前面 999 后面", message: "",  // 不含 "200"
    }] as never;
    const r = matchExpected(baseReport(issues), expected);
    // D1 命中但 evidence_substring 不匹配 → 视为未命中
    expect(r.must_hit_rate).toBeLessThan(1);
  });
});
