import { describe, expect, it } from "vitest";
import {
  buildHealthBody,
  getHealthStatus,
  isHealthOk,
  isLlmConfigured,
} from "./healthRouteModel";

describe("health route model", () => {
  it("maps database status to health and HTTP status", () => {
    expect(isHealthOk("ok")).toBe(true);
    expect(isHealthOk("error")).toBe(false);
    expect(getHealthStatus("ok")).toBe(200);
    expect(getHealthStatus("error")).toBe(503);
  });

  it("detects configured LLM providers from env", () => {
    expect(isLlmConfigured({})).toBe(false);
    expect(isLlmConfigured({ XIAOMI_API_KEY: "x" })).toBe(true);
    expect(isLlmConfigured({ MOONSHOT_API_KEY: "m" })).toBe(true);
  });

  it("builds the full health body", () => {
    expect(buildHealthBody(
      "ok",
      { size: 3, active: 1, pending: 2 },
      { XIAOMI_API_KEY: "x" },
    )).toEqual({
      ok: true,
      db: "ok",
      queue: { size: 3, active: 1, pending: 2 },
      llmConfigured: true,
    });
  });

  it("keeps queue null and LLM false in degraded body", () => {
    expect(buildHealthBody("error", null, {})).toEqual({
      ok: false,
      db: "error",
      queue: null,
      llmConfigured: false,
    });
  });
});

