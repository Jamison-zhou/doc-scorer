import type { LLMConfigItem } from "./llmConfigTypes";

export interface ProviderPreset {
  id: string;
  label: string;
  protocol: "openai" | "anthropic";
  baseUrl: string;
  modelHint: string;
}

export interface LLMConfigFormState {
  name: string;
  presetId: string;
  customProvider: string;
  apiProtocol: "openai" | "anthropic";
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  timeoutMs: number;
  retries: number;
  supportsVision: boolean;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: "openai", label: "OpenAI", protocol: "openai", baseUrl: "https://api.openai.com/v1", modelHint: "gpt-4o / gpt-4o-mini" },
  { id: "anthropic", label: "Anthropic", protocol: "anthropic", baseUrl: "https://api.anthropic.com", modelHint: "claude-opus-4-7 / claude-sonnet-4-6" },
  { id: "azure", label: "Azure OpenAI", protocol: "openai", baseUrl: "", modelHint: "(填部署名,base_url 必填)" },
  { id: "deepseek", label: "深度求索 DeepSeek", protocol: "openai", baseUrl: "https://api.deepseek.com/v1", modelHint: "deepseek-chat / deepseek-reasoner" },
  { id: "qwen", label: "阿里通义 Qwen", protocol: "openai", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", modelHint: "qwen-max / qwen-plus" },
  { id: "zhipu", label: "智谱 GLM", protocol: "openai", baseUrl: "https://open.bigmodel.cn/api/paas/v4", modelHint: "glm-4 / glm-4-flash" },
  { id: "moonshot", label: "月之暗面 Moonshot", protocol: "openai", baseUrl: "https://api.moonshot.cn/v1", modelHint: "moonshot-v1-32k" },
  { id: "xiaomi", label: "小米 MiMo", protocol: "openai", baseUrl: "", modelHint: "mimo-v2.5-pro" },
  { id: "doubao", label: "字节豆包 Doubao", protocol: "openai", baseUrl: "https://ark.cn-beijing.volces.com/api/v3", modelHint: "doubao-pro-32k" },
  { id: "custom", label: "自定义 (手填)", protocol: "openai", baseUrl: "", modelHint: "" },
];

export function getInitialLLMConfigFormState(initial?: LLMConfigItem): LLMConfigFormState {
  const presetId = getInitialPresetId(initial);
  return {
    name: initial?.name ?? "",
    presetId,
    customProvider: initial && presetId === "custom" ? initial.provider : "",
    apiProtocol: (initial?.api_protocol as "openai" | "anthropic") ?? "openai",
    baseUrl: initial?.base_url ?? "",
    apiKey: "",
    model: initial?.model ?? "",
    temperature: initial?.temperature ?? 0,
    timeoutMs: initial?.timeout_ms ?? 30_000,
    retries: initial?.retries ?? 2,
    supportsVision: initial?.supports_vision ?? false,
  };
}

export function applyLLMConfigPreset(
  state: LLMConfigFormState,
  id: string,
  mode: "create" | "edit",
): LLMConfigFormState {
  const preset = PROVIDER_PRESETS.find((p) => p.id === id);
  if (!preset || id === "custom") return { ...state, presetId: id };
  return {
    ...state,
    presetId: id,
    customProvider: "",
    apiProtocol: preset.protocol,
    baseUrl: mode === "create" || !state.baseUrl ? preset.baseUrl : state.baseUrl,
  };
}

export function getLLMConfigEffectiveProvider(state: Pick<LLMConfigFormState, "presetId" | "customProvider">): string {
  return state.presetId === "custom" ? state.customProvider.trim() : state.presetId;
}

export function getLLMConfigPresetHint(presetId: string): string {
  return PROVIDER_PRESETS.find((p) => p.id === presetId)?.modelHint ?? "";
}

export function buildLLMConfigSaveRequest(
  mode: "create" | "edit",
  initial: LLMConfigItem | undefined,
  state: LLMConfigFormState,
):
  | { error: string }
  | {
      request: {
        url: string;
        method: "POST" | "PATCH";
        body: Record<string, unknown>;
      };
    } {
  const effectiveProvider = getLLMConfigEffectiveProvider(state);
  if (!state.name.trim()) return { error: "配置名称必填" };
  if (!effectiveProvider) return { error: "服务商必填(选预设或填自定义名称)" };
  if (!state.model.trim()) return { error: "模型必填" };
  if (mode === "create" && state.apiKey.length < 8) return { error: "API 密钥至少 8 位" };

  const body: Record<string, unknown> = {
    provider: effectiveProvider,
    api_protocol: state.apiProtocol,
    base_url: state.baseUrl || undefined,
    model: state.model.trim(),
    temperature: state.temperature,
    timeout_ms: state.timeoutMs,
    retries: state.retries,
    supports_vision: state.supportsVision,
  };

  if (mode === "create") {
    body.name = state.name.trim();
    body.api_key = state.apiKey;
    return { request: { url: "/api/admin/llm", method: "POST", body } };
  }

  if (!initial) return { error: "缺少待编辑配置" };
  if (state.name.trim() !== initial.name) body.name = state.name.trim();
  if (state.apiKey) body.api_key = state.apiKey;
  return { request: { url: `/api/admin/llm/${initial.id}`, method: "PATCH", body } };
}

function getInitialPresetId(initial?: LLMConfigItem): string {
  if (!initial) return "openai";
  const hit = PROVIDER_PRESETS.find((p) => p.id === initial.provider);
  return hit ? hit.id : "custom";
}
