import { describe, expect, it } from "vitest";
import {
  buildDeleteLlmConfigResponse,
  buildLlmConfigDeleteBlocker,
  buildLlmConfigUpdateData,
  buildLlmModelDuplicateBody,
  buildLlmNameDuplicateBody,
  buildLlmPatchResponse,
  buildNoEncryptionKeyBody,
  getLlmUniqueConflictBody,
  getNextProviderModel,
  isPrismaRecordNotFoundError,
  llmConfigPatchSchema,
} from "./llmDetailRouteModel";

describe("admin LLM detail route model", () => {
  it("validates patch input", () => {
    expect(
      llmConfigPatchSchema.safeParse({
        name: "Claude",
        provider: "anthropic",
        api_protocol: "anthropic",
        base_url: null,
        api_key: "sk-123456",
        model: "claude-sonnet",
        temperature: 0.2,
        timeout_ms: 60_000,
        retries: 2,
        supports_vision: true,
      }).success,
    ).toBe(true);
    expect(llmConfigPatchSchema.safeParse({ api_protocol: "bad" }).success).toBe(false);
    expect(llmConfigPatchSchema.safeParse({ api_key: "short" }).success).toBe(false);
  });

  it("builds update data without leaking the plain API key", () => {
    expect(
      buildLlmConfigUpdateData(
        {
          name: "Claude",
          provider: "anthropic",
          model: "claude-sonnet",
          api_key: "sk-123456",
          temperature: 0.3,
        },
        "admin@example.com",
        "encrypted-key",
      ),
    ).toEqual({
      temperature: 0.3,
      updated_by: "admin@example.com",
      provider: "anthropic",
      model: "claude-sonnet",
      name: "Claude",
      api_key_encrypted: "encrypted-key",
    });
  });

  it("derives next provider/model values from current config and patch input", () => {
    expect(
      getNextProviderModel({
        current: { provider: "openai", model: "gpt-4o" },
        input: { model: "gpt-4.1" },
      }),
    ).toEqual({ provider: "openai", model: "gpt-4.1" });
    expect(
      getNextProviderModel({
        current: { provider: "openai", model: "gpt-4o" },
        input: { provider: "anthropic" },
      }),
    ).toEqual({ provider: "anthropic", model: "gpt-4o" });
  });

  it("builds duplicate, encryption, and success response bodies", () => {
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
    expect(buildLlmPatchResponse("cfg-1")).toEqual({ ok: true, id: "cfg-1" });
    expect(buildDeleteLlmConfigResponse()).toEqual({ ok: true });
  });

  it("maps Prisma unique conflicts and not-found errors", () => {
    expect(getLlmUniqueConflictBody({ code: "P2002", meta: { target: ["name"] } })).toEqual({
      error: "NAME_TAKEN",
      message: "配置名称已存在",
    });
    expect(getLlmUniqueConflictBody({ code: "P2002", meta: { target: ["provider", "model"] } })).toEqual({
      error: "MODEL_TAKEN",
      message: "该服务商下已有同名模型",
    });
    expect(getLlmUniqueConflictBody({ code: "P2002", meta: { target: ["other"] } })).toEqual({
      error: "CONFLICT",
      message: "唯一性约束冲突",
    });
    expect(getLlmUniqueConflictBody({ code: "P2003" })).toBeNull();
    expect(isPrismaRecordNotFoundError({ code: "P2025" })).toBe(true);
    expect(isPrismaRecordNotFoundError({ code: "P2002" })).toBe(false);
  });

  it("blocks missing or active configs from delete", () => {
    expect(buildLlmConfigDeleteBlocker(null)).toEqual({
      status: 404,
      body: { error: "NOT_FOUND" },
    });
    expect(buildLlmConfigDeleteBlocker({ is_active: true })).toEqual({
      status: 400,
      body: { error: "ACTIVE_CANNOT_DELETE", message: "active 配置不能删除，先激活别的或新建" },
    });
    expect(buildLlmConfigDeleteBlocker({ is_active: false })).toBeNull();
  });
});
