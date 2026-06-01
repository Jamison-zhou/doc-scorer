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
import {
  D0_HOLISTIC_CONTRACT_VERSION,
  D0_HOLISTIC_JSON_SCHEMA,
} from "../llmContracts/d0HolisticReview";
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

  it("LLM 返非 object / 缺 themes 数组 → throw", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({ text: "{}", json: { closing: "x" } }), // 缺 themes
      },
    ]);
    await expect(runD0HolisticReview(longText, sampleIssues, "p", llm)).rejects.toThrow(
      "D0_HOLISTIC_INVALID_JSON",
    );
  });

  it("LLM 返 themes 不是数组 → throw", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({ text: "{}", json: { themes: "not an array" } }),
      },
    ]);
    await expect(runD0HolisticReview(longText, sampleIssues, "p", llm)).rejects.toThrow(
      "D0_HOLISTIC_INVALID_JSON",
    );
  });

  it("LLM 抛错 → 冒泡, 由 pipeline.ts 的 Promise.allSettled 接住写 meta.d0_error (避免假阴性沉默失败)", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => {
          throw new Error("LLM 503");
        },
      },
    ]);
    await expect(
      runD0HolisticReview(longText, sampleIssues, "p", llm),
    ).rejects.toThrow("LLM 503");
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
    expect(captured[0]!.jsonSchema).toBe(D0_HOLISTIC_JSON_SCHEMA);
    expect(captured[0]!.traceContext?.contractVersion).toBe(D0_HOLISTIC_CONTRACT_VERSION);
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

  it("新 prompt: user prompt 不含 Layer 1 段落 (D1 已移除,新 prompt 不引用)", async () => {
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
    // 即使传非空 layer1Issues, 新 prompt 也忽略它
    await runD0HolisticReview(longText, sampleIssues, "p", llm);
    // 新行为: user prompt 不再含 "Layer 1" 段落,只有项目名 + 文档全文 + 输出指令
    expect(captured[0]!.user).not.toContain("Layer 1");
    expect(captured[0]!.user).toContain("文档全文:");
    // 2026-05-11 prompt 压缩后 user prompt 极简, 只保留"按 schema 输出 JSON"这种通用提示
    expect(captured[0]!.user).toContain("schema 输出 JSON");
  });

  // ─── 新字段 parse / sanitize 测试 ───────────────────────────────────────────

  it("新字段: LLM 返带 completeness_gaps/adjustment/adjustment_reason 的 JSON → parse 成功,字段值正确", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、基础信息", items: [{ title: "项目背景缺失", severity: "high" }] }],
            closing: "主要失分项: 项目背景缺失。建议补充项目背景描述。",
            completeness_gaps: ["项目背景", "干系人"],
            adjustment: -2,
            adjustment_reason: "通篇空洞，章节只有标题",
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "测试项目", llm);
    expect(result).not.toBeNull();
    expect(result!.completeness_gaps).toEqual(["项目背景", "干系人"]);
    expect(result!.adjustment).toBe(-2);
    expect(result!.adjustment_reason).toBe("通篇空洞，章节只有标题");
  });

  it("新字段: LLM 返旧格式 JSON (无新字段) → 不抛错, 新字段都是 undefined", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、旧格式", items: [{ title: "某问题" }] }],
            closing: "旧格式总评",
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "测试项目", llm);
    expect(result).not.toBeNull();
    expect(result!.completeness_gaps).toBeUndefined();
    expect(result!.adjustment).toBeUndefined();
    expect(result!.adjustment_reason).toBeUndefined();
  });

  it("sanitize adjustment: LLM 返 adjustment: 99 → clamp 到 5", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、x", items: [{ title: "y" }] }],
            adjustment: 99,
            adjustment_reason: "理由",
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    expect(result!.adjustment).toBe(5);
  });

  it("sanitize adjustment: LLM 返 adjustment: -100 → clamp 到 -5", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、x", items: [{ title: "y" }] }],
            adjustment: -100,
            adjustment_reason: "理由",
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    expect(result!.adjustment).toBe(-5);
  });

  it("sanitize adjustment: LLM 返 adjustment: \"high\" (非数字) → undefined", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、x", items: [{ title: "y" }] }],
            adjustment: "high" as unknown as number,
            adjustment_reason: "理由",
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    expect(result!.adjustment).toBeUndefined();
  });

  it("sanitize completeness_gaps: 含未知字段名 → 只保留合法项", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、x", items: [{ title: "y" }] }],
            completeness_gaps: ["项目背景", "报价", "工作量"],
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    expect(result!.completeness_gaps).toEqual(["项目背景"]);
  });

  it("sanitize completeness_gaps: 非数组 (字符串) → undefined", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、x", items: [{ title: "y" }] }],
            completeness_gaps: "项目背景" as unknown as string[],
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    expect(result!.completeness_gaps).toBeUndefined();
  });

  // ─── D0 prompt 重写后回归测试 (Task 3) ───────────────────────────────────────

  it("章节驱动: LLM 返自由主题 title → sanitize 保留 (不强约束 title 内容, 只过滤空 theme)", async () => {
    // prompt 要求 LLM 只用 6 个固定 title, 但 sanitize 不强行过滤非标 title
    // 本 case 验证: 不 crash, 数据透传, 非标 title 原样保留
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [
              {
                title: "自由主题",         // 不在 6 个固定值里
                items: [{ title: "某个问题", severity: "mid" }],
              },
            ],
            closing: "测试总评",
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    // 非标 title 透传不过滤
    expect(result!.themes).toHaveLength(1);
    expect(result!.themes[0]!.title).toBe("自由主题");
    expect(result!.themes[0]!.items[0]!.title).toBe("某个问题");
  });

  it("adjustment 前向兼容: LLM 返非 0 adjustment (如 -2) → sanitize 保留实际值, 不强行清零", async () => {
    // 新 prompt 要求 adjustment 固定输出 0, 但若 LLM 返回非 0, sanitize 保留实际值 (前向兼容)
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: () => ({
          text: "{}",
          json: {
            themes: [{ title: "一、基础信息", items: [{ title: "某问题" }] }],
            adjustment: -2,
            adjustment_reason: "内容质量差",
            closing: "总评",
          },
        }),
      },
    ]);

    const result = await runD0HolisticReview(longText, sampleIssues, "p", llm);
    expect(result).not.toBeNull();
    // sanitize 只 clamp ±5, 不强行清零 — -2 应保留
    expect(result!.adjustment).toBe(-2);
    expect(result!.adjustment_reason).toBe("内容质量差");
  });

  it("system prompt 关键串验证 (2026-05-11 压缩后): 含 字段驱动 / 智能推断 / 口语化 / 绝对不报 / schema", async () => {
    const capturedOpts: LLMCallOptions[] = [];
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d0_holistic",
        respond: (o) => {
          capturedOpts.push(o);
          return {
            text: "{}",
            json: {
              themes: [{ title: "一、基础信息", items: [{ title: "ok" }] }],
              closing: "总评",
            },
          };
        },
      },
    ]);

    await runD0HolisticReview(longText, sampleIssues, "合肥长鑫", llm);

    expect(capturedOpts).toHaveLength(1);
    const systemPrompt = capturedOpts[0]!.system;

    // 2026-05-11 prompt 中度压缩后, "章节驱动"/few-shot "合肥长鑫" 已删,
    // 改验证压缩后仍保留的核心关键词
    expect(systemPrompt).toContain("字段驱动");
    expect(systemPrompt).toContain("智能推断");
    expect(systemPrompt).toContain("口语化");
    // 绝对不报清单 — 新增前置的高频误报规则
    expect(systemPrompt).toContain("绝对不报");
    expect(systemPrompt).toContain("联系方式");
    // JSON schema 仍内联
    expect(systemPrompt).toContain("schema");
  });
});
