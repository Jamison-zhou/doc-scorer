// tests/integration/p2_pipeline_real.test.ts
import { describe, it, expect } from "vitest";
import { runCodeDetectors, runLLMDetectors } from "@/lib/domain/detectors";
import { aggregateReport } from "@/lib/domain/aggregator";
import { MockLLMClient } from "@/lib/platform/llm";
import type { Requirement } from "@/lib/domain/types";
import type { CodeDetectorDicts } from "@/lib/domain/detectors";

const dicts: CodeDetectorDicts = {
  d2: {
    synonym_pairs: [{ a: "用户", b: "人员", mode: "equivalent" }],
    noise_blacklist: ["使用", "系统", "进行"],
  },
  d4: { words: ["适当", "尽快", "相关"] },
  d5: {
    empty_data_keywords: ["为空", "占位"],
    failure_keywords: ["失败", "重试"],
    concurrency_keywords: ["并发", "幂等"],
    read_verbs: ["查询", "显示"],
    write_verbs: ["保存", "提交"],
    multiuser_indicators: ["多用户"],
  },
  d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] },
  d7: {
    keyword_to_platform: [
      { keyword: "后台", expected_platform: "web" },
      { keyword: "App", expected_platform: "mobile" },
    ],
  },
  d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } },
};

describe("P2 8 detector 端到端(mock LLM)", () => {
  it("国电南瑞 fixture-like 输入触发 D1/D2/D3/D4/D5/D6/D7/D10", async () => {
    const reqs: Requirement[] = [
      {
        seq: 1,
        name: "新增用户",
        platforms: [],
        // "用户类别" ×2 让 D2 候选词幸存(freq ≥ 2)
        description: "管理员在后台新增用户类别,管理用户类别审批,多用户协同提交,适当处理",
        reason: "客户要求",
      },
      {
        seq: 2,
        name: "支持 200 人",
        platforms: ["mobile"],
        description: "通过摄像头识别 200 条订单",
        reason: "为减少财务核账时间",
      },
      {
        seq: 3,
        name: "新增人员",
        platforms: ["web"],
        // "人员类别" ×2
        description: "查询人员类别列表,人员类别配置",
        reason: "便于 HR 管理",
      },
    ];

    const llm = new MockLLMClient([
      { match: (o) => o.traceContext?.stage === "d3" && o.user.includes("seq=1"),
        respond: () => ({ text: "{}", json: { closed_loop: false, missing_aspects: ["result"], evidence: "未说明结果" } }) },
      { match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }) },
    ]);

    const codeIssues = await runCodeDetectors(reqs, dicts);
    const llmIssues = await runLLMDetectors(reqs, llm);
    const allIssues = [...codeIssues, ...llmIssues];

    const detectors = new Set(allIssues.map((i) => i.detector));
    expect(detectors.has("D1_numeric_consistency")).toBe(true);
    expect(detectors.has("D2_term_drift")).toBe(true);
    expect(detectors.has("D3_closed_loop")).toBe(true);
    expect(detectors.has("D4_vague_word")).toBe(true);
    expect(detectors.has("D5_boundary_handling")).toBe(true);
    expect(detectors.has("D6_device_spec")).toBe(true);
    expect(detectors.has("D7_platform_consistency")).toBe(true);
    expect(detectors.has("D10_empty_reason")).toBe(true);

    const report = aggregateReport(
      { project_name: "test", requirements: reqs },
      allIssues,
      { llm_calls: 0, elapsed_ms: 0 }
    );
    expect(report.global_warnings.length).toBeGreaterThanOrEqual(1);
    expect(report.requirement_groups.length).toBe(3);
  });

  it("rewriter 写入所有 issue 的 suggestion", async () => {
    const reqs: Requirement[] = [
      {
        seq: 1,
        name: "X",
        platforms: [],
        description: "适当处理",
        reason: "客户要求",
      },
    ];

    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }),
      },
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: (o) => {
          const ids = (o.user.match(/"id":\s*"([^"]+)"/g) ?? []).map((m) =>
            m.match(/"([^"]+)"$/)![1]
          );
          return {
            text: "{}",
            json: { suggestions: ids.map((id) => ({ id, suggestion: `请补充:${id}` })) },
          };
        },
      },
    ]);

    const codeIssues = await runCodeDetectors(reqs, dicts);
    const llmIssues = await runLLMDetectors(reqs, llm);
    const allIssues = [...codeIssues, ...llmIssues];

    const report = aggregateReport(
      { project_name: "test", requirements: reqs },
      allIssues,
      { llm_calls: 0, elapsed_ms: 0 }
    );
    const { applyRewrites } = await import("@/lib/domain/rewriter");
    await applyRewrites(report, llm);

    const total = report.global_warnings.length +
      report.requirement_groups.reduce((s, g) => s + g.issues.length, 0);
    expect(total).toBeGreaterThan(0);
    // 每个 issue 都该有 suggestion
    for (const i of report.global_warnings) expect(i.suggestion).toBeTruthy();
    for (const g of report.requirement_groups) {
      for (const i of g.issues) expect(i.suggestion).toBeTruthy();
    }
  });
});
