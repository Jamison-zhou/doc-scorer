import { describe, it, expect } from "vitest";
import { extractDocument, EXTRACTOR_SYSTEM_PROMPT } from "./extractor";
import { EXTRACTOR_CONTRACT_VERSION, EXTRACTOR_JSON_SCHEMA } from "./llmContracts/extractor";
import { MockLLMClient } from "@/lib/platform/llm";
import type { LLMCallOptions } from "@/lib/platform/llm";

describe("domain/extractor", () => {
  it("调用 LLM 一次，返回结构化 ExtractedDoc", async () => {
    const capturedOpts: LLMCallOptions[] = [];
    const llm = new MockLLMClient([
      {
        match: (o) => o.system === EXTRACTOR_SYSTEM_PROMPT,
        respond: (opts) => {
          capturedOpts.push(opts);
          return {
            text: JSON.stringify({
              project_name: "智慧食堂",
              delivery_date: "2026-12-31",
              requirements: [
                {
                  seq: 1,
                  name: "用户登录",
                  platforms: ["web"],
                  description: "管理员通过后台登录",
                  reason: "权限管控",
                },
              ],
            }),
            json: {
              project_name: "智慧食堂",
              delivery_date: "2026-12-31",
              requirements: [
                {
                  seq: 1,
                  name: "用户登录",
                  platforms: ["web"],
                  description: "管理员通过后台登录",
                  reason: "权限管控",
                },
              ],
            },
          };
        },
      },
    ]);

    const result = await extractDocument("原始文本", llm);
    expect(result.project_name).toBe("智慧食堂");
    expect(result.requirements).toHaveLength(1);
    expect(result.requirements[0].name).toBe("用户登录");
    expect(llm.getCallCount()).toBe(1);
    expect(capturedOpts[0]!.jsonSchema).toBe(EXTRACTOR_JSON_SCHEMA);
    expect(capturedOpts[0]!.traceContext?.contractVersion).toBe(EXTRACTOR_CONTRACT_VERSION);
  });

  it("LLM 返回非法 platforms 时归一化或剔除", async () => {
    const llm = new MockLLMClient([
      {
        match: () => true,
        respond: () => ({
          text: "{}",
          json: {
            project_name: "X",
            requirements: [
              {
                seq: 1,
                name: "test",
                platforms: ["web", "invalid", "mobile"],
                description: "x",
                reason: "x",
              },
            ],
          },
        }),
      },
    ]);
    const result = await extractDocument("x", llm);
    expect(result.requirements[0].platforms).toEqual(["web", "mobile"]); // invalid 被剔除
  });

  it("LLM 返回空 requirements 时抛错", async () => {
    const llm = new MockLLMClient([
      {
        match: () => true,
        respond: () => ({
          text: "{}",
          json: { project_name: "X", requirements: [] },
        }),
      },
    ]);
    await expect(extractDocument("x", llm)).rejects.toThrow(/no requirements/i);
  });

  it("LLM 调用失败时向上抛错", async () => {
    const llm = new MockLLMClient([]); // 无任何响应 → 抛错
    await expect(extractDocument("x", llm)).rejects.toThrow();
  });
});
