/**
 * lib/domain/requirementsBreakdown.test.ts
 *
 * 验:
 *   - happy path: LLM 返合法 schema → 正确解析 + sanitize
 *   - 空文档: < 50 字 → 直接返 null
 *   - LLM 返非 JSON / 缺 breakdown 数组 → 返 null,不抛
 *   - sanitize: 空 title 的 item 被过滤 + function_points/dev_assignments 默认空数组
 */

import { describe, it, expect } from "vitest";
import { runRequirementsBreakdown } from "./requirementsBreakdown";
import { MockLLMClient } from "@/lib/platform/llm";

describe("runRequirementsBreakdown", () => {
  it("happy path: 返合法 breakdown", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "requirements_breakdown",
        respond: () => ({
          text: "{}",
          json: {
            project_name: "测试项目",
            baseline_version: "V5.39.7",
            breakdown: [
              {
                id: "B1",
                title: "新增操作日志查询",
                version: "V5.39.7",
                background: "审计需要",
                overview: "通知中心-操作日志查询页",
                scenarios: "PM 在通知中心点'操作日志'tab",
                function_points: ["按时间筛选", "按操作员筛选"],
                optimization: { suggestions: "复用现有日志中间件", feasibility: "可行" },
                exception_scenarios: "数据量 > 10w 时分页",
                dev_assignments: [
                  { module: "管理后台", task: "前端表格 + 筛选", role_hint: "【后台前端 李四】" },
                ],
              },
            ],
          },
        }),
      },
    ]);

    const result = await runRequirementsBreakdown(
      "通知中心新增操作日志查询".repeat(10),
      "测试项目",
      llm,
    );
    expect(result).not.toBeNull();
    expect(result!.project_name).toBe("测试项目");
    expect(result!.baseline_version).toBe("V5.39.7");
    expect(result!.breakdown).toHaveLength(1);
    expect(result!.breakdown[0]!.id).toBe("B1");
    expect(result!.breakdown[0]!.function_points).toHaveLength(2);
  });

  it("文档太短 (< 50 字) → 直接返 null,不调 LLM", async () => {
    const llm = new MockLLMClient([
      { match: () => true, respond: () => ({ text: "{}", json: { breakdown: [] } }) },
    ]);
    const result = await runRequirementsBreakdown("太短", "x", llm);
    expect(result).toBeNull();
  });

  it("LLM 返缺 breakdown 数组 → 返 null", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "requirements_breakdown",
        respond: () => ({ text: "{}", json: { project_name: "x" } }),
      },
    ]);
    const result = await runRequirementsBreakdown("a".repeat(100), "x", llm);
    expect(result).toBeNull();
  });

  it("sanitize: 空 title 的 item 被过滤", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "requirements_breakdown",
        respond: () => ({
          text: "{}",
          json: {
            project_name: "x",
            baseline_version: "待定",
            breakdown: [
              { id: "B1", title: "valid" },
              { id: "B2", title: undefined },
              null,
            ],
          },
        }),
      },
    ]);
    const result = await runRequirementsBreakdown("a".repeat(100), "x", llm);
    expect(result).not.toBeNull();
    expect(result!.breakdown).toHaveLength(1);
    expect(result!.breakdown[0]!.id).toBe("B1");
  });

  it("LLM 抛错 → 不抛,返 null", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "requirements_breakdown",
        respond: () => {
          throw new Error("LLM down");
        },
      },
    ]);
    const result = await runRequirementsBreakdown("a".repeat(100), "x", llm);
    expect(result).toBeNull();
  });
});
