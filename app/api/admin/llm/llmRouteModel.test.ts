import { describe, expect, it } from "vitest";
import {
  buildLlmConfigCreateData,
  buildLlmConfigCreateResponse,
  buildLlmConfigListItems,
  buildLlmModelDuplicateBody,
  buildLlmNameDuplicateBody,
  buildNoEncryptionKeyBody,
  llmConfigCreateSchema,
  maskApiKey,
} from "./llmRouteModel";

describe("admin LLM route model", () => {
  it("validates create input", () => {
    expect(
      llmConfigCreateSchema.safeParse({
        name: "Claude",
        provider: "anthropic",
        api_protocol: "anthropic",
        base_url: "https://api.anthropic.com",
        api_key: "sk-123456",
        model: "claude-sonnet",
      }).success,
    ).toBe(true);
    expect(llmConfigCreateSchema.safeParse({ name: "Claude", api_key: "short" }).success).toBe(false);
  });

  it("masks API keys without exposing the full value", () => {
    expect(maskApiKey("")).toBe("(空)");
    expect(maskApiKey("12345678")).toBe("(隐藏)");
    expect(maskApiKey("abcd12345678wxyz")).toBe("abcd••••••••••••wxyz");
  });

  it("builds list items with decrypted, missing-key, and failed-decrypt mask states", () => {
    const row = {
      id: "cfg-1",
      name: "Claude",
      provider: "anthropic",
      api_protocol: "anthropic",
      base_url: null,
      model: "claude-sonnet",
      temperature: 0,
      timeout_ms: 30_000,
      retries: 2,
      is_active: false,
      supports_vision: true,
      api_key_encrypted: "encrypted",
      updated_by: "admin",
      updated_at: new Date("2026-05-31T00:00:00.000Z"),
    };

    expect(buildLlmConfigListItems([row], "key", () => "abcd12345678wxyz")).toEqual([
      {
        id: "cfg-1",
        name: "Claude",
        provider: "anthropic",
        api_protocol: "anthropic",
        base_url: null,
        model: "claude-sonnet",
        temperature: 0,
        timeout_ms: 30000,
        retries: 2,
        is_active: false,
        supports_vision: true,
        api_key_masked: "abcd••••••••••••wxyz",
        updated_by: "admin",
        updated_at: "2026-05-31T00:00:00.000Z",
      },
    ]);
    expect(buildLlmConfigListItems([row], undefined, () => "plain")[0]?.api_key_masked).toBe("(无加密 key 无法解析)");
    expect(
      buildLlmConfigListItems([row], "key", () => {
        throw new Error("bad key");
      })[0]?.api_key_masked,
    ).toBe("(解密失败 - encryption key 不匹配)");
  });

  it("builds create payloads with defaults", () => {
    expect(
      buildLlmConfigCreateData(
        {
          name: "Claude",
          provider: "anthropic",
          api_key: "sk-123456",
          model: "claude-sonnet",
        },
        "encrypted",
        "admin@example.com",
      ),
    ).toEqual({
      name: "Claude",
      provider: "anthropic",
      api_protocol: "openai",
      base_url: null,
      api_key_encrypted: "encrypted",
      model: "claude-sonnet",
      temperature: 0,
      timeout_ms: 30000,
      retries: 2,
      supports_vision: false,
      is_active: false,
      updated_by: "admin@example.com",
    });
  });

  it("builds duplicate, encryption, and create response bodies", () => {
    expect(buildLlmNameDuplicateBody("Claude")).toEqual({
      error: "NAME_TAKEN",
      message: '配置名称 "Claude" 已存在',
    });
    expect(buildLlmModelDuplicateBody("anthropic", "claude-sonnet", "Claude")).toEqual({
      error: "MODEL_TAKEN",
      message: 'anthropic 下已有模型 "claude-sonnet" (配置: Claude)',
    });
    expect(buildNoEncryptionKeyBody()).toEqual({
      error: "NO_ENCRYPTION_KEY",
      message: "加密密钥未配置，请联系管理员",
    });
    expect(buildLlmConfigCreateResponse({ id: "cfg-1", name: "Claude" })).toEqual({
      id: "cfg-1",
      name: "Claude",
    });
  });
});
