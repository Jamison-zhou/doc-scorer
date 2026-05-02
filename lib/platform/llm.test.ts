import { describe, it, expect } from "vitest";
import { MockLLMClient, isLLMResultJson } from "./llm";

describe("platform/llm — MockLLMClient", () => {
  it("按预设响应返回文本", async () => {
    const client = new MockLLMClient([
      { match: () => true, respond: () => ({ text: "ok" }) },
    ]);
    const r = await client.call({ system: "", user: "anything" });
    expect(r.text).toBe("ok");
    expect(r.cached).toBe(false);
  });

  it("按预设响应返回 JSON 当 schema 提供", async () => {
    const client = new MockLLMClient([
      {
        match: (opts) => opts.user.includes("extract"),
        respond: () => ({ text: '{"x":1}', json: { x: 1 } }),
      },
    ]);
    const r = await client.call<{ x: number }>({
      system: "extractor",
      user: "extract this",
      jsonSchema: { type: "object" },
    });
    expect(r.json).toEqual({ x: 1 });
    expect(isLLMResultJson(r)).toBe(true);
  });

  it("无匹配响应抛错", async () => {
    const client = new MockLLMClient([]);
    await expect(client.call({ system: "", user: "x" })).rejects.toThrow(/no mock match/i);
  });

  it("trace 字段透传到 result", async () => {
    const client = new MockLLMClient([
      { match: () => true, respond: () => ({ text: "ok" }) },
    ]);
    const r = await client.call({
      system: "",
      user: "x",
      traceContext: { stage: "extract", runId: "r1" },
    });
    expect(r.trace?.stage).toBe("extract");
    expect(r.trace?.runId).toBe("r1");
  });
});
