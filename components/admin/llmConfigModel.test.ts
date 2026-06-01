import { describe, expect, it } from "vitest";
import {
  canActivateConfig,
  canDeleteConfig,
  countActiveConfigs,
  formatParameterSummary,
  formatTestResultSummary,
  getApiProtocolMeta,
} from "./llmConfigModel";
import type { LLMConfigItem } from "./llmConfigTypes";

const active: LLMConfigItem = {
  id: "active-id",
  name: "主配置",
  provider: "openai",
  api_protocol: "openai",
  base_url: "https://api.openai.com/v1",
  model: "gpt-4o",
  temperature: 0.2,
  timeout_ms: 30_000,
  retries: 2,
  is_active: true,
  supports_vision: true,
  api_key_masked: "sk-a***tail",
  updated_by: "admin",
  updated_at: "2026-05-31T00:00:00.000Z",
};

const inactive: LLMConfigItem = {
  ...active,
  id: "inactive-id",
  name: "备用配置",
  is_active: false,
};

describe("llmConfigModel", () => {
  it("counts active configs", () => {
    expect(countActiveConfigs([active, inactive])).toBe(1);
  });

  it("returns API protocol metadata", () => {
    expect(getApiProtocolMeta("anthropic")).toEqual({
      label: "Anthropic API",
      title: "Anthropic Messages API",
    });
    expect(getApiProtocolMeta("openai")).toEqual({
      label: "OpenAI API",
      title: "OpenAI 兼容协议",
    });
  });

  it("formats parameter summaries", () => {
    expect(formatParameterSummary(active)).toBe("温度 0.2 / 超时 30000ms / 重试 2");
  });

  it("derives action availability from active and busy state", () => {
    expect(canActivateConfig(active, null)).toBe(false);
    expect(canActivateConfig(inactive, null)).toBe(true);
    expect(canActivateConfig(inactive, "inactive-id")).toBe(false);

    expect(canDeleteConfig(active, null)).toBe(false);
    expect(canDeleteConfig(inactive, null)).toBe(true);
    expect(canDeleteConfig(inactive, "inactive-id")).toBe(false);
  });

  it("formats connection test results", () => {
    expect(formatTestResultSummary({ id: "active-id", ok: true, latency_ms: 123, sample: "pong" })).toEqual({
      ok: true,
      text: "✓ 123ms · pong",
    });
    expect(formatTestResultSummary({ id: "active-id", ok: false, error: "bad key" })).toEqual({
      ok: false,
      text: "✗ bad key",
    });
  });
});
