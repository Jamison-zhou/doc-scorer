// lib/domain/detectors/d0_holisticReview.test.ts
//
// 验:
//   - happy path: LLM 返合法 schema (themes 数组 + closing) → 正确解析
//   - 空文档 (< 50 字) → 返 null,**不调 LLM**
//   - LLM 返非 JSON / 缺 themes → 返 null,不抛
//   - LLM 抛错 → 不抛,返 null
//   - sanitize: 空 title 的 theme / 空 items 数组的 theme 被过滤
//   - 有 images 时 → LLMCallOptions.images 被透传
//   - 多 LLM stage match: 必须 match traceContext.stage === "d0_holistic"

import { describe, it, expect } from "vitest";
import { runD0HolisticReview } from "./d0_holisticReview";
import { MockLLMClient } from "@/lib/platform/llm";
import type { Issue } from "../types";
import type { LLMCallOptions, LLMVisionImage } from "@/lib/platform/llm";

const sampleIssues: Issue[] = [
  {
    id: "iss-1",
    detector: "D1_numeric_consistency",
    severity: "high",
    scope: "single",
    affected_seqs: [1],
    evidence: "200 人 vs 200 条",
    message: "数值量纲不一致",
  },
];

const longText = "这是一份完整的售前需求文档".repeat(20); // > 50 字

describe("runD0HolisticReview", () => {
  it("happy path: LLM 返合法 schema → 正确解析 themes + closing", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [
              {
                title: "一、基础信息缺失",
                items: [
                  {
                    title: "**交付日期为空**",
                    consequence: "无法排期",
                    ask: "明确日期",
                    severity: "high",
                  },
                ],
              },
              {
                title: "二、需求描述模糊",
                items: [
                  { title: "AB 减定义自相矛盾", severity: "mid" },
                ],
              },
            ],
            closing: "整体不及格,核心需求逻辑全是坑",
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "测试项目", llm);
    expect(result).not.toBeNull();
    expect(result!.themes).toHaveLength(2);
    expect(result!.themes[0]!.title).toBe("一、基础信息缺失");
    expect(result!.themes[0]!.items[0]!.severity).toBe("high");
    expect(result!.closing).toContain("不及格");
    expect(llm.getCallCount()).toBe(1);
  });

  it("文档太短 (< 50 字) → 返 null,不调 LLM", async () => {
    const llm = new MockLLMClient([
      { match: () => true, respond: () => ({ text: "{}", json: { themes: [] } }) },
    ]);
    const result = await runD0HolisticReview("太短", sampleIssues, "p", llm);
    expect(result).toBeNull();
    expect(llm.getCallCount()).toBe(0);
  });

  it("空字符串 → 返 null,不调 LLM", async () => {
    const llm = new MockLLMClient([
      { match: () => true, respond: () => ({ text: "{}", json: { themes: [] } }) },
    ]);
    const result = await runD0HolisticReview("", sampleIssues, "p", llm);
    expect(result).toBeNull();
    expect(llm.getCallCount()).toBe(0);
  });

  it("LLM 返非 object / 缺 themes 数组 → 返 null,不抛", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({ text: "{}", json: { closing: "x" } }), // 缺 themes
      },
    ]);
    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).toBeNull();
  });

  it("LLM 返 themes 不是数组 → 返 null", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({ text: "{}", json: { themes: "not an array" } }),
      },
    ]);
    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).toBeNull();
  });

  it("LLM 抛错 → 不抛,返 null", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => {
          throw new Error("LLM 503");
        },
      },
    ]);
    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).toBeNull();
  });

  it("sanitize: 空 title 的 theme / 空 items 数组的 theme 被过滤", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [
              { title: "一、合法主题", items: [{ title: "ok" }] },
              { title: 123 as unknown, items: [{ title: "x" }] }, // 非 string title 应被过滤
              { title: "二、空 items", items: [] },                // 空 items 应被过滤
              { title: "三、items 全无 title", items: [{ title: undefined as unknown }] }, // 内部全过滤后 items=0 → 整 theme 删
              null,
              { title: "四、items 部分 title 为 null", items: [{ title: "ok2" }, null, { title: undefined as unknown }] },
            ],
            closing: "x",
          },
        }),
      },
    ]);
    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    // 只剩"一、"和"四、"两个 theme
    expect(result!.themes).toHaveLength(2);
    expect(result!.themes[0]!.title).toBe("一、合法主题");
    expect(result!.themes[1]!.title).toBe("四、items 部分 title 为 null");
    expect(result!.themes[1]!.items).toHaveLength(1);
    expect(result!.themes[1]!.items[0]!.title).toBe("ok2");
  });

  it("有 images 时 → LLMCallOptions.images 被透传", async () => {
    const captured: LLMCallOptions[] = [];
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: (o) => {
          captured.push(o);
          return {
            text: "{}",
            json: { themes: [{ title: "x", items: [{ title: "y" }] }] },
          };
        },
      },
    ]);

    const images: LLMVisionImage[] = [
      { contentType: "image/png", dataBase64: "iVBORw0KGgo=" },
      { contentType: "image/jpeg", dataBase64: "/9j/4AAQ=" },
    ];
    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm, images);
    expect(result).not.toBeNull();
    expect(captured).toHaveLength(1);
    expect(captured[0]!.images).toEqual(images);
    // 同时 user prompt 末尾应带"附图"提示
    expect(captured[0]!.user).toContain("附图 (2 张)");
  });

  it("没有 images 时 → opts.images undefined,user prompt 不含'附图'提示", async () => {
    const captured: LLMCallOptions[] = [];
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: (o) => {
          captured.push(o);
          return {
            text: "{}",
            json: { themes: [{ title: "x", items: [{ title: "y" }] }] },
          };
        },
      },
    ]);

    await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(captured[0]!.images).toBeUndefined();
    expect(captured[0]!.user).not.toContain("附图");
  });

  it("traceContext.stage 必须是 d0_holistic (multi-stage match 区分)", async () => {
    // 模拟 LLM mock 仅响应 d0_holistic 这一 stage,其他 stage 响应不应被命中。
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "requirements_breakdown",
        respond: () => ({ text: "{}", json: { breakdown: [] } }),
      },
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: { themes: [{ title: "x", items: [{ title: "y" }] }] },
        }),
      },
    ]);
    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    expect(result!.themes).toHaveLength(1);
  });

  it("layer1Issues 为空 → 不抛,user prompt 含 fallback 提示", async () => {
    const captured: LLMCallOptions[] = [];
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: (o) => {
          captured.push(o);
          return {
            text: "{}",
            json: { themes: [{ title: "x", items: [{ title: "y" }] }] },
          };
        },
      },
    ]);
    await runD0HolisticReview(longText, [], "p", llm);
    expect(captured[0]!.user).toContain("Layer 1 没找到细粒度问题");
  });
});
