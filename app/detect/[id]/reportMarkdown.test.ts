import { describe, it, expect } from "vitest";
import type { DetectionReport } from "@/lib/domain/types";
import { generateReportMarkdown } from "./reportMarkdown";

function makeReport(): DetectionReport {
  return {
    project_name: "智慧食堂",
    global_warnings: [
      {
        id: "global-1",
        detector: "D3_closed_loop",
        severity: "high",
        scope: "cross",
        affected_seqs: [1, 2],
        evidence: "全局证据",
        message: "跨需求缺少闭环",
        suggestion: "补充异常路径",
      },
    ],
    requirement_groups: [
      {
        seq: 1,
        name: "订餐管理",
        issues: [
          {
            id: "issue-1",
            detector: "D5_boundary_handling",
            severity: "mid",
            scope: "single",
            affected_seqs: [1],
            evidence: "订餐成功",
            message: "缺少失败处理",
            suggestion: "增加失败提示",
          },
        ],
        severity_counts: { high: 0, mid: 1, low: 0 },
      },
      {
        seq: 2,
        name: "空分组",
        issues: [],
        severity_counts: { high: 0, mid: 0, low: 0 },
      },
    ],
    meta: {
      total_issues: 2,
      severity_counts: { high: 1, mid: 1, low: 0 },
      elapsed_ms: 100,
      llm_calls: 2,
      detector_versions: {},
    },
  };
}

describe("generateReportMarkdown", () => {
  it("renders report metadata, global issues, grouped issues, evidence, and suggestions", () => {
    const md = generateReportMarkdown(makeReport(), "demo.docx", "2026-05-30 12:00", "run-1");

    expect(md).toContain("# 智慧食堂");
    expect(md).toContain("**来源**:demo.docx");
    expect(md).toContain("**run id**:`run-1`");
    expect(md).toContain("**完成于**:2026-05-30 12:00");
    expect(md).toContain("**问题总数**:2(需修正 1 · 建议修改 1 · 可优化 0)");
    expect(md).toContain("### [HIGH] D3_closed_loop");
    expect(md).toContain("*scope*: `cross` · seq: `1, 2`");
    expect(md).toContain("**问题**:跨需求缺少闭环");
    expect(md).toContain("全局证据");
    expect(md).toContain("**建议**:补充异常路径");
    expect(md).toContain("## 1. 订餐管理 (1)");
    expect(md).toContain("### [MEDIUM] D5_boundary_handling");
    expect(md).not.toContain("## 2. 空分组");
  });

  it("falls back to filename when project name is empty", () => {
    const report = makeReport();
    report.project_name = "";

    const md = generateReportMarkdown(report, "fallback.docx", "2026-05-30", "run-2");

    expect(md.startsWith("# fallback.docx")).toBe(true);
  });
});
