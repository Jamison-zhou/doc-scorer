import { describe, it, expect, vi, beforeEach } from "vitest";
import { MockLLMClient, MoonshotLLMClient, AnthropicLLMClient, isLLMResultJson, tryRepairJson } from "./llm";

describe("platform/llm — tryRepairJson", () => {
  it("修复中文字符串内未转义的 ASCII 双引号(真实失败 case)", () => {
    const broken = `{ "project_name": "国电南瑞集团", "requirements": [ { "seq": 1, "name": "通知中心-新增"操作日志"" } ] }`;
    const fixed = tryRepairJson(broken);
    expect(fixed).not.toBeNull();
    const parsed = JSON.parse(fixed!) as { requirements: Array<{ seq: number; name: string }> };
    expect(parsed.requirements[0]!.seq).toBe(1);
    expect(parsed.requirements[0]!.name).toBe('通知中心-新增"操作日志"');
  });

  it("剥 markdown fence 后能 parse", () => {
    const wrapped = '```json\n{"a":1,"b":"x"}\n```';
    const fixed = tryRepairJson(wrapped);
    expect(fixed).not.toBeNull();
    expect(JSON.parse(fixed!)).toEqual({ a: 1, b: "x" });
  });

  it("已经合法的 JSON 不被破坏", () => {
    const ok = '{"a":1,"b":"with \\"escaped\\" quote"}';
    const fixed = tryRepairJson(ok);
    expect(fixed).not.toBeNull();
    expect(JSON.parse(fixed!)).toEqual({ a: 1, b: 'with "escaped" quote' });
  });

  it("无 JSON 起始字符返回 null", () => {
    expect(tryRepairJson("Sorry I can't do that")).toBeNull();
  });
});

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

// ===== Moonshot 实现测试 =====

describe("platform/llm — MoonshotLLMClient", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("成功调用返回 text 与 token 用量", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: "hello world" } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
    });
    global.fetch = fetchMock as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    const r = await client.call({ system: "sys", user: "hi" });
    expect(r.text).toBe("hello world");
    expect(r.usage).toEqual({ input: 10, output: 5 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("jsonSchema 提供时自动 parse JSON", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: '{"a":1,"b":"x"}' } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
    }) as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    const r = await client.call<{ a: number; b: string }>({
      system: "",
      user: "x",
      jsonSchema: { type: "object" },
    });
    expect(r.json).toEqual({ a: 1, b: "x" });
  });

  it("429 自动重试，第 3 次成功", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, text: async () => "rate limit" })
      .mockResolvedValueOnce({ ok: false, status: 429, text: async () => "rate limit" })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: "ok" } }],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        }),
      });
    global.fetch = fetchMock as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    const r = await client.call({ system: "", user: "x", retries: 2 });
    expect(r.text).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("超过重试次数仍失败抛错", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "boom",
    }) as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    await expect(client.call({ system: "", user: "x", retries: 1 })).rejects.toThrow(/500/);
  });

  it("400 不重试", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => "bad request",
    });
    global.fetch = fetchMock as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    await expect(client.call({ system: "", user: "x", retries: 3 })).rejects.toThrow(/400/);
    expect(fetchMock).toHaveBeenCalledOnce(); // 不重试
  });
});

// ===== AnthropicLLMClient 测试 =====

describe("platform/llm — AnthropicLLMClient", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const makeClient = () =>
    new AnthropicLLMClient({
      apiKey: "sk-ant-test",
      baseUrl: "https://api.anthropic.com",
      defaultModel: "claude-3-5-sonnet-20241022",
    });

  it("成功调用返回 text 与 token 用量", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: "text", text: "hello world" }],
        usage: { input_tokens: 10, output_tokens: 5 },
      }),
    });
    global.fetch = fetchMock as any;

    const r = await makeClient().call({ system: "sys", user: "hi" });
    expect(r.text).toBe("hello world");
    expect(r.usage).toEqual({ input: 10, output: 5 });
    expect(r.cached).toBe(false);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("请求体包含 cache_control: ephemeral 及 beta header", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: "text", text: "ok" }],
        usage: { input_tokens: 5, output_tokens: 2 },
      }),
    });
    global.fetch = fetchMock as any;

    await makeClient().call({ system: "my system prompt", user: "hi" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/v1/messages");

    // beta header 存在
    const headers = init.headers as Record<string, string>;
    expect(headers["anthropic-beta"]).toBe("prompt-caching-2024-07-31");

    // system 是 array with cache_control
    const body = JSON.parse(init.body as string) as {
      system: Array<{ type: string; text: string; cache_control: { type: string } }>;
    };
    expect(Array.isArray(body.system)).toBe(true);
    expect(body.system[0]).toMatchObject({
      type: "text",
      text: "my system prompt",
      cache_control: { type: "ephemeral" },
    });
  });

  it("首次调用: cache_creation_input_tokens 透传到 result 并打印日志", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: "text", text: "result" }],
        usage: {
          input_tokens: 2000,
          output_tokens: 50,
          cache_creation_input_tokens: 2000,
          cache_read_input_tokens: 0,
        },
      }),
    }) as any;

    const consoleSpy = vi.spyOn(console, "log");
    const r = await makeClient().call({
      system: "big system prompt",
      user: "doc content",
      traceContext: { stage: "score" },
    });

    expect(r.cache_creation_input_tokens).toBe(2000);
    expect(r.cache_read_input_tokens).toBeUndefined();
    const logArg: string = consoleSpy.mock.calls.find((c) =>
      String(c[0]).includes("cache 已建立")
    )![0] as string;
    expect(logArg).toContain("cache 已建立");
    expect(logArg).toContain("cache_creation_input_tokens=2000");
    expect(logArg).toContain("stage=score");
  });

  it("后续命中: cache_read_input_tokens 透传到 result 并打印日志", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: "text", text: "result2" }],
        usage: {
          input_tokens: 200,
          output_tokens: 50,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 2000,
        },
      }),
    }) as any;

    const consoleSpy = vi.spyOn(console, "log");
    const r = await makeClient().call({
      system: "big system prompt",
      user: "doc content 2",
      traceContext: { stage: "score" },
    });

    expect(r.cache_read_input_tokens).toBe(2000);
    expect(r.cache_creation_input_tokens).toBeUndefined();
    const logArg: string = consoleSpy.mock.calls.find((c) =>
      String(c[0]).includes("cache 命中")
    )![0] as string;
    expect(logArg).toContain("cache_read_input_tokens=2000");
    expect(logArg).toContain("节省约 1800 tokens");
    expect(logArg).toContain("stage=score");
  });

  it("无 cache 字段时 result 不含 cache 属性", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: "text", text: "ok" }],
        usage: { input_tokens: 5, output_tokens: 2 },
      }),
    }) as any;

    const r = await makeClient().call({ system: "s", user: "u" });
    expect(r.cache_creation_input_tokens).toBeUndefined();
    expect(r.cache_read_input_tokens).toBeUndefined();
  });
});

// ===== API Key AES 加解密测试 =====

import { decryptApiKey, encryptApiKey } from "./llm";

describe("platform/llm — encryptApiKey / decryptApiKey", () => {
  it("encrypt then decrypt 还原原文", () => {
    // 32 字节 base64：Buffer.alloc(32).fill('a').toString('base64')
    const key = Buffer.alloc(32, "a").toString("base64");
    const enc = encryptApiKey("sk-secret-12345", key);
    const dec = decryptApiKey(enc, key);
    expect(dec).toBe("sk-secret-12345");
    expect(enc).not.toContain("sk-secret"); // 密文不含明文
  });

  it("不同 key 解密失败", () => {
    const key1 = Buffer.alloc(32, "a").toString("base64");
    const key2 = Buffer.alloc(32, "b").toString("base64");
    const enc = encryptApiKey("sk-x", key1);
    expect(() => decryptApiKey(enc, key2)).toThrow();
  });
});
