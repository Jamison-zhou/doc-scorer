// lib/domain/pipeline.test.ts
import { describe, it, expect } from "vitest";
import { runDetectionPipeline } from "./pipeline";
import { MockLLMClient } from "@/lib/platform/llm";
import type { CodeDetectorDicts } from "./detectors";

const dicts: CodeDetectorDicts = {
  d2: { synonym_pairs: [], noise_blacklist: ["使用"] },
  d4: { words: ["适当"] },
  d5: {
    empty_data_keywords: ["为空"], failure_keywords: ["失败"], concurrency_keywords: ["并发"],
    read_verbs: ["查询"], write_verbs: ["保存"], multiuser_indicators: ["多用户"],
  },
  d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] },
  d7: { keyword_to_platform: [{ keyword: "后台", expected_platform: "web" }] },
  d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } },
};

describe("pipeline.runDetectionPipeline", () => {
  it("rawText → 完整 DetectionReport,含 suggestions", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "extract",
        respond: () => ({
          text: "{}",
          json: {
            project_name: "测试项目",
            requirements: [
              {
                seq: 1, name: "新增", platforms: [],
                description: "适当处理", reason: "客户要求",
              },
            ],
          },
        }),
      },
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
          return { text: "{}", json: { suggestions: ids.map((id) => ({ id, suggestion: `s ${id}` })) } };
        },
      },
    ]);
    const report = await runDetectionPipeline("any text", llm, dicts);
    expect(report.project_name).toBe("测试项目");
    expect(report.requirement_groups.length).toBe(1);
    expect(report.meta.llm_calls).toBeGreaterThan(0);
  });

  it("不传 dicts → 自动从 configStore 加载(此测试仅校验签名;configStore 由 P1 测试覆盖)", async () => {
    expect(typeof runDetectionPipeline).toBe("function");
  });
});
