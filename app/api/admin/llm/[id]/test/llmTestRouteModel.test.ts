import { describe, expect, it } from "vitest";
import {
  buildLlmTestConfigErrorBody,
  buildLlmTestDecryptErrorBody,
  buildLlmTestFetchErrorBody,
  buildLlmTestHeaders,
  buildLlmTestNotFoundBody,
  buildLlmTestPromptBody,
  buildLlmTestSuccessBody,
  buildLlmTestUpstreamErrorBody,
  extractLlmTestSample,
  getLlmTestBaseUrl,
  getLlmTestEndpoint,
  getLlmTestTimeoutMs,
} from "./llmTestRouteModel";

describe("admin LLM test route model", () => {
  it("builds stable small error bodies", () => {
    expect(buildLlmTestNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildLlmTestConfigErrorBody()).toEqual({
      ok: false,
      error: "加密密钥未配置，请联系管理员",
    });
    expect(buildLlmTestDecryptErrorBody()).toEqual({
      ok: false,
      error: "API 密钥解密失败，请检查加密配置",
    });
  });

  it("derives base URLs and endpoint URLs", () => {
    expect(getLlmTestBaseUrl({ base_url: "https://custom.example/v1", provider: "openai" })).toBe(
      "https://custom.example/v1",
    );
    expect(getLlmTestBaseUrl({ base_url: null, provider: "xiaomi" })).toBe("https://api.xiaomimimo.com/v1");
    expect(getLlmTestBaseUrl({ base_url: null, provider: "moonshot" })).toBe("https://api.moonshot.cn/v1");
    expect(getLlmTestEndpoint("https://api.example/v1")).toBe("https://api.example/v1/chat/completions");
  });

  it("builds request headers, body, and clamped timeout", () => {
    expect(buildLlmTestHeaders("sk-test")).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer sk-test",
    });
    expect(buildLlmTestPromptBody({ model: "kimi-k2", temperature: 1 })).toEqual({
      model: "kimi-k2",
      messages: [{ role: "user", content: "回复一个字:好" }],
      max_tokens: 512,
      temperature: 1,
    });
    expect(getLlmTestTimeoutMs(10_000)).toBe(10_000);
    expect(getLlmTestTimeoutMs(60_000)).toBe(30_000);
  });

  it("builds upstream and fetch failure bodies", () => {
    expect(buildLlmTestUpstreamErrorBody(401, 123)).toEqual({
      ok: false,
      error: "上游服务返回 HTTP 401，请检查 base_url / model / api_key",
      latency_ms: 123,
    });
    expect(buildLlmTestFetchErrorBody(456)).toEqual({
      ok: false,
      error: "连接测试失败，请检查网络或超时设置",
      latency_ms: 456,
    });
  });

  it("extracts a bounded sample and builds success bodies", () => {
    expect(
      extractLlmTestSample({
        choices: [{ message: { content: "好".repeat(80) } }],
      }),
    ).toBe("好".repeat(50));
    expect(extractLlmTestSample({ choices: [{ message: {} }] })).toBe("(无 content)");
    expect(buildLlmTestSuccessBody(100, { choices: [{ message: { content: "好" } }] })).toEqual({
      ok: true,
      latency_ms: 100,
      sample: "好",
    });
  });
});
