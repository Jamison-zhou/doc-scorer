// lib/platform/llm.vision.test.ts
//
// 验:MoonshotLLMClient.call() 的 OpenAI vision 协议:
//   - 不带 images → messages[1].content 是 string
//   - 带 1 张 png base64 → messages[1].content 是 array,长度 2 (1 text + 1 image_url),
//     image_url.url 含 "data:image/png;base64,..."
//   - 带 2 张 → array 长度 3 (1 text + 2 image_url)
//
// 用 vi.stubGlobal("fetch", vi.fn()) 拦截,verify body.messages 形状。

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { MoonshotLLMClient } from "./llm";

interface CapturedRequest {
  url: string;
  body: {
    model: string;
    messages: Array<{
      role: string;
      content:
        | string
        | Array<
            | { type: "text"; text: string }
            | { type: "image_url"; image_url: { url: string } }
          >;
    }>;
  };
}

function makeFetchSpy(): { fetchMock: ReturnType<typeof vi.fn>; calls: CapturedRequest[] } {
  const calls: CapturedRequest[] = [];
  const fetchMock = vi.fn(async (url: string, init: { body: string }) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: "ok" } }],
        usage: { prompt_tokens: 100, completion_tokens: 50 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  return { fetchMock, calls };
}

describe("MoonshotLLMClient — OpenAI vision content shape", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function makeClient(): MoonshotLLMClient {
    return new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "kimi-vision",
    });
  }

  it("无 images → user content 是普通 string", async () => {
    const { fetchMock, calls } = makeFetchSpy();
    vi.stubGlobal("fetch", fetchMock);

    const client = makeClient();
    const r = await client.call({ system: "sys", user: "你好" });

    expect(r.text).toBe("ok");
    expect(calls).toHaveLength(1);
    const userMsg = calls[0]!.body.messages[1]!;
    expect(userMsg.role).toBe("user");
    expect(typeof userMsg.content).toBe("string");
    expect(userMsg.content).toBe("你好");
  });

  it("带 1 张 png → content 是 array,长度 2 (1 text + 1 image_url),image_url.url 含 data: URI", async () => {
    const { fetchMock, calls } = makeFetchSpy();
    vi.stubGlobal("fetch", fetchMock);

    const client = makeClient();
    const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    await client.call({
      system: "sys",
      user: "看图回答",
      images: [{ contentType: "image/png", dataBase64: PNG_B64 }],
      supportsVision: true,
    });

    const userMsg = calls[0]!.body.messages[1]!;
    expect(Array.isArray(userMsg.content)).toBe(true);
    const arr = userMsg.content as Array<
      { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }
    >;
    expect(arr).toHaveLength(2);
    expect(arr[0]!.type).toBe("text");
    expect((arr[0] as { type: "text"; text: string }).text).toBe("看图回答");
    expect(arr[1]!.type).toBe("image_url");
    const imgPart = arr[1] as { type: "image_url"; image_url: { url: string } };
    expect(imgPart.image_url.url).toBe(`data:image/png;base64,${PNG_B64}`);
    expect(imgPart.image_url.url).toContain("data:image/png;base64,");
  });

  it("带 2 张 → array 长度 3 (1 text + 2 image_url),且不同 mime 都正确", async () => {
    const { fetchMock, calls } = makeFetchSpy();
    vi.stubGlobal("fetch", fetchMock);

    const client = makeClient();
    await client.call({
      system: "sys",
      user: "对比两张图",
      images: [
        { contentType: "image/png", dataBase64: "AAAA" },
        { contentType: "image/jpeg", dataBase64: "/9j/4AAQ" },
      ],
      supportsVision: true,
    });

    const userMsg = calls[0]!.body.messages[1]!;
    expect(Array.isArray(userMsg.content)).toBe(true);
    const arr = userMsg.content as Array<
      { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }
    >;
    expect(arr).toHaveLength(3);
    expect(arr[0]!.type).toBe("text");
    expect(arr[1]!.type).toBe("image_url");
    expect(arr[2]!.type).toBe("image_url");
    expect((arr[1] as { type: "image_url"; image_url: { url: string } }).image_url.url).toBe(
      "data:image/png;base64,AAAA",
    );
    expect((arr[2] as { type: "image_url"; image_url: { url: string } }).image_url.url).toBe(
      "data:image/jpeg;base64,/9j/4AAQ",
    );
  });

  it("空 images 数组 → 仍走 string 路径 (跟无 images 一致)", async () => {
    const { fetchMock, calls } = makeFetchSpy();
    vi.stubGlobal("fetch", fetchMock);

    const client = makeClient();
    await client.call({ system: "sys", user: "x", images: [] });

    const userMsg = calls[0]!.body.messages[1]!;
    expect(typeof userMsg.content).toBe("string");
    expect(userMsg.content).toBe("x");
  });

  it("有 images 但 supportsVision=false (默认) → 回退 string 路径,不发图片", async () => {
    const { fetchMock, calls } = makeFetchSpy();
    vi.stubGlobal("fetch", fetchMock);

    const client = makeClient();
    await client.call({
      system: "sys",
      user: "不发图",
      images: [{ contentType: "image/png", dataBase64: "AAAA" }],
      // supportsVision 未传 → 默认 false
    });

    const userMsg = calls[0]!.body.messages[1]!;
    expect(typeof userMsg.content).toBe("string");
    expect(userMsg.content).toBe("不发图");
  });
});
