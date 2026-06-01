import { describe, it, expect, vi } from "vitest";
import {
  forceTemperatureForModel,
  forceTimeoutForModel,
  REASONING_DISABLED_THINKING_TEMP,
  shouldDisableThinking,
} from "./modelCompatibility";

describe("LLM model compatibility", () => {
  it("forces Kimi K2.x temperature to the thinking-disabled value", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const temperature = forceTemperatureForModel("kimi-k2.6", 0, "xiaomi", "extract");

      expect(temperature).toBe(REASONING_DISABLED_THINKING_TEMP);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('model "kimi-k2.6"'),
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("preserves Kimi K2.x temperature when already compatible", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const temperature = forceTemperatureForModel(
        "kimi-k2-thinking",
        REASONING_DISABLED_THINKING_TEMP,
        "xiaomi",
        "extract",
      );

      expect(temperature).toBe(REASONING_DISABLED_THINKING_TEMP);
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("preserves non-Kimi temperature", () => {
    expect(forceTemperatureForModel("moonshot-v1-8k", 0, "moonshot", "extract")).toBe(0);
    expect(forceTemperatureForModel("gpt-4o", 0.2, "openai", "d0_holistic")).toBe(0.2);
  });

  it("currently preserves requested timeout for all models", () => {
    expect(forceTimeoutForModel("kimi-k2.6", 180_000, "xiaomi", "extract")).toBe(180_000);
    expect(forceTimeoutForModel("moonshot-v1-8k", 30_000, "moonshot", "extract")).toBe(30_000);
  });

  it("disables thinking only for Kimi K2.x models", () => {
    expect(shouldDisableThinking("kimi-k2.6")).toBe(true);
    expect(shouldDisableThinking("kimi-k2-thinking")).toBe(true);
    expect(shouldDisableThinking("moonshot-v1-8k")).toBe(false);
  });
});
