// app/api/detect/route.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

// 关键:在 import route 之前 mock 依赖
// P1 parseDocument 返回 ParsedDocument = { text, format }，不是 string。
// 此处 mock 必须返回相同结构，否则 route.ts 的 .text 提取会报错。
vi.mock("@/lib/platform/docParser", () => ({
  parseDocument: vi.fn(async () => ({ text: "原文 raw text", format: "docx" as const })),
}));

vi.mock("@/lib/platform/llm", async () => {
  const actual = await vi.importActual<typeof import("@/lib/platform/llm")>("@/lib/platform/llm");
  return {
    ...actual,
    createLLMFromActiveConfig: vi.fn(async () =>
      new actual.MockLLMClient([
        {
          match: (o) => o.traceContext?.stage === "extract",
          respond: () => ({
            text: "{}",
            // extractor 拒绝空 requirements,给一个最小条目;不会触发任何 detector(空字典)
            json: {
              project_name: "测试",
              requirements: [
                { seq: 1, name: "需求一", platforms: [], description: "x", reason: "y" },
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
          respond: () => ({ text: "{}", json: { suggestions: [] } }),
        },
      ])
    ),
  };
});

vi.mock("@/lib/domain/detectors", async () => {
  const actual = await vi.importActual<typeof import("@/lib/domain/detectors")>("@/lib/domain/detectors");
  return {
    ...actual,
    loadDictsFromConfigStore: vi.fn(async () => ({
      d2: { synonym_pairs: [], noise_blacklist: [] },
      d4: { words: [] },
      d5: {
        empty_data_keywords: [], failure_keywords: [], concurrency_keywords: [],
        read_verbs: [], write_verbs: [], multiuser_indicators: [],
      },
      d6: { device_keywords: [], model_patterns: [] },
      d7: { keyword_to_platform: [] },
      d10: { blacklist_phrases: [], thresholds: { min_reason_length: 8, min_residual_length: 5 } },
    })),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/detect", () => {
  it("multipart 上传 → 返回 DetectionReport JSON", async () => {
    const { POST } = await import("./route");
    const blob = new Blob(["fake docx bytes"], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const fd = new FormData();
    fd.append("file", blob, "test.docx");
    const req = new Request("http://x/api/detect", { method: "POST", body: fd });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.project_name).toBe("测试");
    expect(Array.isArray(body.requirement_groups)).toBe(true);
  });

  it("无 file 字段 → 400", async () => {
    const { POST } = await import("./route");
    const fd = new FormData();
    const req = new Request("http://x/api/detect", { method: "POST", body: fd });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("docParser 抛错 → 500 + error message", async () => {
    const { parseDocument } = await import("@/lib/platform/docParser");
    (parseDocument as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("bad docx")
    );
    const { POST } = await import("./route");
    const blob = new Blob(["x"], { type: "application/octet-stream" });
    const fd = new FormData();
    fd.append("file", blob, "test.docx");
    const req = new Request("http://x/api/detect", { method: "POST", body: fd });
    const res = await POST(req);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain("bad docx");
  });
});
