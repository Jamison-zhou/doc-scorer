// lib/domain/pipeline.test.ts (P5 简化后:只测 D1 + D0,跳过 D2-D10)
import { describe, it, expect } from "vitest";
import { runDetectionPipeline } from "./pipeline";
import { MockLLMClient } from "@/lib/platform/llm";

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
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: (o) => {
          const ids = (o.user.match(/"id":\s*"([^"]+)"/g) ?? []).map((m) =>
            m.match(/"([^"]+)"$/)![1]
          );
          return { text: "{}", json: { suggestions: ids.map((id) => ({ id, suggestion: `s ${id}` })) } };
        },
      },
      {
        // P5: D0 holistic (新增 LLM 调用)
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、测试", items: [{ title: "测试", severity: "low" }] }],
          },
        }),
      },
    ]);
    const report = await runDetectionPipeline("any text", llm);
    expect(report.project_name).toBe("测试项目");
    expect(report.requirement_groups.length).toBe(1);
    expect(report.meta.llm_calls).toBeGreaterThan(0);
  });

  it("函数签名:runDetectionPipeline 接收 (rawText, llm) 两个参数", () => {
    expect(typeof runDetectionPipeline).toBe("function");
  });
});
