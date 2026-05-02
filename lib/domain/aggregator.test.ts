// lib/domain/aggregator.test.ts
import { describe, it, expect } from "vitest";
import { aggregateReport } from "./aggregator";
import type { ExtractedDoc, Issue } from "./types";

const doc: ExtractedDoc = {
  project_name: "测试项目",
  delivery_date: "2026-12-31",
  requirements: [
    { seq: 1, name: "需求一", platforms: ["web"], description: "x", reason: "y" },
    { seq: 2, name: "需求二", platforms: ["mobile"], description: "x", reason: "y" },
  ],
};

describe("domain/aggregator", () => {
  it("空 issues → DetectionReport 含空 groups", () => {
    const report = aggregateReport(doc, [], { llm_calls: 1, elapsed_ms: 100 });
    expect(report.project_name).toBe("测试项目");
    expect(report.global_warnings).toEqual([]);
    expect(report.requirement_groups).toHaveLength(2);
    expect(report.meta.total_issues).toBe(0);
  });

  it("issues 按 seq 分组", () => {
    const issues: Issue[] = [
      { id: "i1", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "i2", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [2], evidence: "", message: "" },
      { id: "i3", detector: "D10_empty_reason", severity: "low", scope: "single", affected_seqs: [2], evidence: "", message: "" },
    ];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    const seq1Group = report.requirement_groups.find((g) => g.seq === 1)!;
    const seq2Group = report.requirement_groups.find((g) => g.seq === 2)!;
    expect(seq1Group.issues).toHaveLength(1);
    expect(seq2Group.issues).toHaveLength(2);
  });

  it("scope=cross 的 issues 进 global_warnings", () => {
    const issues: Issue[] = [
      { id: "i1", detector: "D2_term_drift", severity: "mid", scope: "cross", affected_seqs: [1, 2], evidence: "", message: "" },
      { id: "i2", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [1], evidence: "", message: "" },
    ];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    expect(report.global_warnings).toHaveLength(1);
    expect(report.global_warnings[0].id).toBe("i1");
    // cross issue 不重复进 requirement_groups
    expect(report.requirement_groups[0].issues).toHaveLength(1);
    expect(report.requirement_groups[0].issues[0].id).toBe("i2");
  });

  it("每组 issues 按 severity 排序：高 > 中 > 低", () => {
    const issues: Issue[] = [
      { id: "low", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "high", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "mid", detector: "D6_device_spec", severity: "mid", scope: "single", affected_seqs: [1], evidence: "", message: "" },
    ];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    const seq1 = report.requirement_groups.find((g) => g.seq === 1)!;
    expect(seq1.issues.map((i) => i.id)).toEqual(["high", "mid", "low"]);
  });

  it("severity_counts 正确", () => {
    const issues: Issue[] = [
      { id: "1", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "2", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "3", detector: "D6_device_spec", severity: "mid", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "4", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [2], evidence: "", message: "" },
    ];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    expect(report.meta.severity_counts).toEqual({ high: 2, mid: 1, low: 1 });
    expect(report.meta.total_issues).toBe(4);
    expect(report.requirement_groups[0].severity_counts).toEqual({ high: 2, mid: 1, low: 0 });
  });

  it("meta.detector_versions 含已运行 detector 的版本号", () => {
    const issues: Issue[] = [];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    expect(report.meta.elapsed_ms).toBe(100);
    expect(report.meta.llm_calls).toBe(1);
  });
});
