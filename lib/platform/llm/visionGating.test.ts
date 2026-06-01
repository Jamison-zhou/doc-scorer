import { describe, it, expect } from "vitest";
import type { LLMCallOptions, LLMCallResult, LLMClient } from "../llm";
import { VisionGatingClient } from "./visionGating";

class CapturingClient implements LLMClient {
  lastOptions: LLMCallOptions | null = null;

  async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    this.lastOptions = opts;
    return {
      text: "ok",
      usage: { input: 1, output: 1 },
      elapsed_ms: 0,
      cached: false,
    };
  }
}

describe("VisionGatingClient", () => {
  it("exposes the configured vision support flag", () => {
    expect(new VisionGatingClient(new CapturingClient(), true).supportsVision).toBe(true);
    expect(new VisionGatingClient(new CapturingClient(), false).supportsVision).toBe(false);
  });

  it("injects the configured vision support flag into each call", async () => {
    const inner = new CapturingClient();
    const client = new VisionGatingClient(inner, true);

    await client.call({ system: "sys", user: "u", supportsVision: false });

    expect(inner.lastOptions?.supportsVision).toBe(true);
  });

  it("preserves other call options", async () => {
    const inner = new CapturingClient();
    const client = new VisionGatingClient(inner, false);

    await client.call({
      system: "sys",
      user: "u",
      jsonSchema: { type: "object" },
      temperature: 0.2,
      traceContext: { stage: "extract", runId: "r1" },
    });

    expect(inner.lastOptions).toMatchObject({
      system: "sys",
      user: "u",
      jsonSchema: { type: "object" },
      temperature: 0.2,
      supportsVision: false,
      traceContext: { stage: "extract", runId: "r1" },
    });
  });
});
