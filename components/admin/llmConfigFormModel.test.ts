import { describe, expect, it } from "vitest";
import type { LLMConfigItem } from "./llmConfigTypes";
import {
  PROVIDER_PRESETS,
  applyLLMConfigPreset,
  buildLLMConfigSaveRequest,
  getInitialLLMConfigFormState,
  getLLMConfigEffectiveProvider,
  getLLMConfigPresetHint,
} from "./llmConfigFormModel";

const existingConfig: LLMConfigItem = {
  id: "cfg-1",
  name: "主配置",
  provider: "internal-llm",
  api_protocol: "anthropic",
  base_url: "https://llm.example.com",
  model: "claude-sonnet",
  temperature: 0.3,
  timeout_ms: 45_000,
  retries: 1,
  is_active: false,
  supports_vision: true,
  api_key_masked: "sk-***tail",
  updated_by: "admin",
  updated_at: "2026-05-31T00:00:00.000Z",
};

describe("llmConfigFormModel", () => {
  it("keeps provider presets and model hints available to the form", () => {
    expect(PROVIDER_PRESETS.find((preset) => preset.id === "openai")).toMatchObject({
      label: "OpenAI",
      protocol: "openai",
      baseUrl: "https://api.openai.com/v1",
    });
    expect(PROVIDER_PRESETS.find((preset) => preset.id === "anthropic")).toMatchObject({
      protocol: "anthropic",
      modelHint: "claude-opus-4-7 / claude-sonnet-4-6",
    });
    expect(getLLMConfigPresetHint("xiaomi")).toBe("mimo-v2.5-pro");
    expect(getLLMConfigPresetHint("missing")).toBe("");
  });

  it("builds initial form state for create and custom-provider edit modes", () => {
    expect(getInitialLLMConfigFormState(undefined)).toMatchObject({
      name: "",
      presetId: "openai",
      customProvider: "",
      apiProtocol: "openai",
      baseUrl: "",
      apiKey: "",
      model: "",
      temperature: 0,
      timeoutMs: 30_000,
      retries: 2,
      supportsVision: false,
    });

    expect(getInitialLLMConfigFormState(existingConfig)).toMatchObject({
      name: "主配置",
      presetId: "custom",
      customProvider: "internal-llm",
      apiProtocol: "anthropic",
      baseUrl: "https://llm.example.com",
      model: "claude-sonnet",
      temperature: 0.3,
      timeoutMs: 45_000,
      retries: 1,
      supportsVision: true,
    });
  });

  it("applies provider presets without overwriting existing edit base URLs", () => {
    const createState = getInitialLLMConfigFormState(undefined);
    expect(applyLLMConfigPreset(createState, "deepseek", "create")).toMatchObject({
      presetId: "deepseek",
      customProvider: "",
      apiProtocol: "openai",
      baseUrl: "https://api.deepseek.com/v1",
    });

    const editState = getInitialLLMConfigFormState(existingConfig);
    expect(applyLLMConfigPreset(editState, "openai", "edit")).toMatchObject({
      presetId: "openai",
      customProvider: "",
      apiProtocol: "openai",
      baseUrl: "https://llm.example.com",
    });
    expect(applyLLMConfigPreset({ ...editState, baseUrl: "" }, "anthropic", "edit")).toMatchObject({
      presetId: "anthropic",
      apiProtocol: "anthropic",
      baseUrl: "https://api.anthropic.com",
    });
    expect(applyLLMConfigPreset(editState, "custom", "edit")).toMatchObject({
      presetId: "custom",
      customProvider: "internal-llm",
      baseUrl: "https://llm.example.com",
    });
  });

  it("derives the effective provider from custom or preset state", () => {
    expect(getLLMConfigEffectiveProvider({ ...getInitialLLMConfigFormState(undefined), presetId: "custom", customProvider: " my-llm " }))
      .toBe("my-llm");
    expect(getLLMConfigEffectiveProvider({ ...getInitialLLMConfigFormState(undefined), presetId: "qwen" }))
      .toBe("qwen");
  });

  it("validates and builds create save requests", () => {
    expect(buildLLMConfigSaveRequest("create", undefined, getInitialLLMConfigFormState(undefined))).toEqual({
      error: "配置名称必填",
    });

    const request = buildLLMConfigSaveRequest("create", undefined, {
      ...getInitialLLMConfigFormState(undefined),
      name: " OpenAI 主力 ",
      presetId: "custom",
      customProvider: " internal ",
      model: " gpt-4o ",
      baseUrl: "",
      apiKey: "sk-123456",
      temperature: 0.2,
      timeoutMs: 60_000,
      retries: 3,
      supportsVision: true,
    });

    expect(request).toEqual({
      request: {
        url: "/api/admin/llm",
        method: "POST",
        body: {
          name: "OpenAI 主力",
          provider: "internal",
          api_protocol: "openai",
          base_url: undefined,
          model: "gpt-4o",
          temperature: 0.2,
          timeout_ms: 60_000,
          retries: 3,
          supports_vision: true,
          api_key: "sk-123456",
        },
      },
    });
  });

  it("builds edit save requests while only sending changed name and non-empty api key", () => {
    expect(buildLLMConfigSaveRequest("edit", existingConfig, {
      ...getInitialLLMConfigFormState(existingConfig),
      name: "主配置",
      apiKey: "",
    })).toEqual({
      request: {
        url: "/api/admin/llm/cfg-1",
        method: "PATCH",
        body: {
          provider: "internal-llm",
          api_protocol: "anthropic",
          base_url: "https://llm.example.com",
          model: "claude-sonnet",
          temperature: 0.3,
          timeout_ms: 45_000,
          retries: 1,
          supports_vision: true,
        },
      },
    });

    expect(buildLLMConfigSaveRequest("edit", existingConfig, {
      ...getInitialLLMConfigFormState(existingConfig),
      name: " 主配置 2 ",
      apiKey: "new-secret",
    })).toMatchObject({
      request: {
        method: "PATCH",
        body: {
          name: "主配置 2",
          api_key: "new-secret",
        },
      },
    });
  });
});
