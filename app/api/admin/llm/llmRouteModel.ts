import { z } from "zod";

export const LLM_PROTOCOLS = ["openai", "anthropic"] as const;

export const llmConfigCreateSchema = z.object({
  name: z.string().min(1).max(50),
  provider: z.string().min(1).max(40),
  api_protocol: z.enum(LLM_PROTOCOLS).optional(),
  base_url: z.string().url().optional(),
  api_key: z.string().min(8, "api_key 至少 8 位"),
  model: z.string().min(1).max(80),
  temperature: z.number().min(0).max(2).optional(),
  timeout_ms: z.number().int().min(1000).max(120_000).optional(),
  retries: z.number().int().min(0).max(5).optional(),
  supports_vision: z.boolean().optional(),
});

export type LlmConfigCreateInput = z.infer<typeof llmConfigCreateSchema>;

export interface LlmConfigListRow {
  id: string;
  name: string;
  provider: string;
  api_protocol: string;
  base_url: string | null;
  model: string;
  temperature: number;
  timeout_ms: number;
  retries: number;
  is_active: boolean;
  supports_vision: boolean;
  api_key_encrypted: string;
  updated_by: string | null;
  updated_at: Date;
}

export function maskApiKey(key: string): string {
  if (!key) return "(空)";
  if (key.length <= 8) return "(隐藏)";
  return `${key.slice(0, 4)}••••••••••••${key.slice(-4)}`;
}

export function buildLlmConfigListItems(
  configs: LlmConfigListRow[],
  encryptionKey: string | undefined,
  decryptApiKey: (encrypted: string, key: string) => string,
) {
  return configs.map((config) => {
    let masked = "(无加密 key 无法解析)";
    if (encryptionKey) {
      try {
        masked = maskApiKey(decryptApiKey(config.api_key_encrypted, encryptionKey));
      } catch {
        masked = "(解密失败 - encryption key 不匹配)";
      }
    }

    return {
      id: config.id,
      name: config.name,
      provider: config.provider,
      api_protocol: config.api_protocol,
      base_url: config.base_url,
      model: config.model,
      temperature: config.temperature,
      timeout_ms: config.timeout_ms,
      retries: config.retries,
      is_active: config.is_active,
      supports_vision: config.supports_vision,
      api_key_masked: masked,
      updated_by: config.updated_by,
      updated_at: config.updated_at.toISOString(),
    };
  });
}

export function buildLlmConfigCreateData(
  input: LlmConfigCreateInput,
  encryptedApiKey: string,
  updatedBy: string,
) {
  return {
    name: input.name,
    provider: input.provider,
    api_protocol: input.api_protocol ?? "openai",
    base_url: input.base_url ?? null,
    api_key_encrypted: encryptedApiKey,
    model: input.model,
    temperature: input.temperature ?? 0,
    timeout_ms: input.timeout_ms ?? 30_000,
    retries: input.retries ?? 2,
    supports_vision: input.supports_vision ?? false,
    is_active: false,
    updated_by: updatedBy,
  };
}

export function buildLlmNameDuplicateBody(name: string) {
  return { error: "NAME_TAKEN", message: `配置名称 "${name}" 已存在` };
}

export function buildLlmModelDuplicateBody(provider: string, model: string, duplicateName: string) {
  return { error: "MODEL_TAKEN", message: `${provider} 下已有模型 "${model}" (配置: ${duplicateName})` };
}

export function buildNoEncryptionKeyBody() {
  return { error: "NO_ENCRYPTION_KEY", message: "加密密钥未配置，请联系管理员" };
}

export function buildLlmConfigCreateResponse(config: { id: string; name: string }) {
  return { id: config.id, name: config.name };
}
