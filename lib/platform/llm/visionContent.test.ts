import { describe, it, expect, vi } from "vitest";
import { buildAnthropicUserContent, buildOpenAIUserContent } from "./visionContent";

const images = [
  { contentType: "image/png", dataBase64: "png-base64" },
  { contentType: "image/jpeg", dataBase64: "jpeg-base64" },
];

describe("LLM vision content builders", () => {
  it("falls back to text when vision is disabled", () => {
    expect(
      buildOpenAIUserContent({
        user: "hello",
        images,
        supportsVision: false,
        provider: "Xiaomi",
        stage: "d0",
        logPrefix: "[llm]",
      }),
    ).toBe("hello");
  });

  it("builds OpenAI-compatible image content", () => {
    expect(
      buildOpenAIUserContent({
        user: "hello",
        images,
        supportsVision: true,
        provider: "OpenAI",
        stage: "d0",
        logPrefix: "[llm]",
      }),
    ).toEqual([
      { type: "text", text: "hello" },
      { type: "image_url", image_url: { url: "data:image/png;base64,png-base64" } },
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,jpeg-base64" } },
    ]);
  });

  it("builds Anthropic image content", () => {
    expect(
      buildAnthropicUserContent({
        user: "hello",
        images,
        supportsVision: true,
        provider: "Anthropic",
        stage: "d0",
        logPrefix: "[llm/anthropic]",
      }),
    ).toEqual([
      { type: "text", text: "hello" },
      {
        type: "image",
        source: { type: "base64", media_type: "image/png", data: "png-base64" },
      },
      {
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data: "jpeg-base64" },
      },
    ]);
  });

  it("warns when images are skipped", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      buildAnthropicUserContent({
        user: "hello",
        images,
        supportsVision: false,
        provider: "Anthropic",
        stage: "extract",
        logPrefix: "[llm/anthropic]",
      });

      expect(warnSpy).toHaveBeenCalledWith(
        "[llm/anthropic] Anthropic supportsVision=false,跳过 2 张图片 (stage=extract)",
      );
    } finally {
      warnSpy.mockRestore();
    }
  });
});
