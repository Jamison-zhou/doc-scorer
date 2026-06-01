import { describe, it, expect } from "vitest";
import type { DetectionReport, Issue } from "@/lib/domain/types";
import { allIssues, extractGradeFromHolistic, fmtFull } from "./reportViewModel";

const issueA: Issue = {
  id: "issue-a",
  detector: "D1_numeric_consistency",
  severity: "high",
  scope: "single",
  affected_seqs: [1],
  evidence: "金额 100",
  message: "金额前后不一致",
};

const issueB: Issue = {
  id: "issue-b",
  detector: "D4_vague_word",
  severity: "mid",
  scope: "single",
  affected_seqs: [2],
  evidence: "快速",
  message: "表述偏模糊",
};

function makeReport(): DetectionReport {
  return {
    project_name: "测试项目",
    global_warnings: [issueA],
    requirement_groups: [
      {
        seq: 1,
        name: "需求一",
        issues: [issueA, issueB],
        severity_counts: { high: 1, mid: 1, low: 0 },
      },
    ],
    meta: {
      total_issues: 3,
      severity_counts: { high: 2, mid: 1, low: 0 },
      elapsed_ms: 1000,
      llm_calls: 1,
      detector_versions: {},
    },
  };
}

describe("reportViewModel", () => {
  it("deduplicates issues by id across global warnings and requirement groups", () => {
    expect(allIssues(makeReport()).map((issue) => issue.id)).toEqual(["issue-a", "issue-b"]);
  });

  it("extracts the holistic grade from closing text", () => {
    expect(extractGradeFromHolistic("整体评级 B 级,建议继续补充边界条件。")).toBe("B");
    expect(extractGradeFromHolistic("评级 A- 级")).toBe("A-");
    expect(extractGradeFromHolistic("没有评级")).toBeNull();
  });

  it("formats local datetime for report headers", () => {
    expect(fmtFull("2026-05-30T10:20:00")).toBe("2026-05-30 10:20");
  });
});
