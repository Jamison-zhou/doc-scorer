import { z } from "zod";

export const LLM_PROTOCOLS = ["openai", "anthropic"] as const;

export const llmConfigPatchSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  provider: z.string().min(1).max(40).optional(),
  api_protocol: z.enum(LLM_PROTOCOLS).optional(),
  base_url: z.string().url().nullable().optional(),
  api_key: z.string().min(8, "api_key 至少 8 位").optional(),
  model: z.string().min(1).max(80).optional(),
  temperature: z.number().min(0).max(2).optional(),
  timeout_ms: z.number().int().min(1000).max(120_000).optional(),
  retries: z.number().int().min(0).max(5).optional(),
  supports_vision: z.boolean().optional(),
});

export type LlmConfigPatchInput = z.infer<typeof llmConfigPatchSchema>;

export interface LlmErrorBody {
  error:
    | "NAME_TAKEN"
    | "MODEL_TAKEN"
    | "NO_ENCRYPTION_KEY"
    | "CONFLICT"
    | "NOT_FOUND"
    | "ACTIVE_CANNOT_DELETE";
  message?: string;
}

export function buildLlmConfigUpdateData(
  input: LlmConfigPatchInput,
  updatedBy: string,
  encryptedApiKey?: string,
): Record<string, unknown> {
  const { api_key: _apiKey, provider, model, name, ...rest } = input;
  const data: Record<string, unknown> = { ...rest, updated_by: updatedBy };

  if (provider !== undefined) data.provider = provider;
  if (model !== undefined) data.model = model;
  if (name !== undefined) data.name = name;
  if (encryptedApiKey !== undefined) data.api_key_encrypted = encryptedApiKey;

  return data;
}

export function getNextProviderModel({
  current,
  input,
}: {
  current: { provider: string; model: string };
  input: Pick<LlmConfigPatchInput, "provider" | "model">;
}) {
  return {
    provider: input.provider ?? current.provider,
    model: input.model ?? current.model,
  };
}

export function buildLlmNameDuplicateBody(name: string): LlmErrorBody {
  return { error: "NAME_TAKEN", message: `配置名称 "${name}" 已存在` };
}

export function buildLlmModelDuplicateBody(provider: string, model: string, duplicateName: string): LlmErrorBody {
  return { error: "MODEL_TAKEN", message: `${provider} 下已有模型 "${model}" (配置: ${duplicateName})` };
}

export function buildNoEncryptionKeyBody(): LlmErrorBody {
  return { error: "NO_ENCRYPTION_KEY", message: "加密密钥未配置，请联系管理员" };
}

export function buildLlmPatchResponse(id: string) {
  return { ok: true, id };
}

export function buildDeleteLlmConfigResponse() {
  return { ok: true };
}

export function getLlmUniqueConflictBody(error: unknown): LlmErrorBody | null {
  const err = error as { code?: string; meta?: { target?: string[] } };
  if (err?.code !== "P2002") return null;

  const target = err.meta?.target ?? [];
  if (target.includes("name")) {
    return { error: "NAME_TAKEN", message: "配置名称已存在" };
  }
  if (target.includes("provider") && target.includes("model")) {
    return { error: "MODEL_TAKEN", message: "该服务商下已有同名模型" };
  }
  return { error: "CONFLICT", message: "唯一性约束冲突" };
}

export function isPrismaRecordNotFoundError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2025";
}

export function buildLlmConfigDeleteBlocker(config: { is_active: boolean } | null): {
  status: 400 | 404;
  body: LlmErrorBody;
} | null {
  if (!config) {
    return { status: 404, body: { error: "NOT_FOUND" } };
  }
  if (config.is_active) {
    return {
      status: 400,
      body: { error: "ACTIVE_CANNOT_DELETE", message: "active 配置不能删除，先激活别的或新建" },
    };
  }
  return null;
}
