export interface LlmTestBaseUrlInput {
  base_url?: string | null;
  provider: string;
}

export interface LlmTestPromptInput {
  model: string;
  temperature: number;
}

export interface LlmTestJson {
  choices?: Array<{ message?: { content?: string } }>;
}

export function buildLlmTestNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildLlmTestConfigErrorBody() {
  return {
    ok: false,
    error: "加密密钥未配置，请联系管理员",
  };
}

export function buildLlmTestDecryptErrorBody() {
  return {
    ok: false,
    error: "API 密钥解密失败，请检查加密配置",
  };
}

export function getLlmTestBaseUrl(config: LlmTestBaseUrlInput) {
  return config.base_url ?? (config.provider === "xiaomi"
    ? "https://api.xiaomimimo.com/v1"
    : "https://api.moonshot.cn/v1");
}

export function getLlmTestEndpoint(baseUrl: string) {
  return `${baseUrl}/chat/completions`;
}

export function buildLlmTestHeaders(apiKey: string) {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
}

export function buildLlmTestPromptBody(config: LlmTestPromptInput) {
  return {
    model: config.model,
    messages: [{ role: "user", content: "回复一个字:好" }],
    max_tokens: 512,
    temperature: config.temperature,
  };
}

export function getLlmTestTimeoutMs(timeoutMs: number) {
  return Math.min(timeoutMs, 30_000);
}

export function buildLlmTestUpstreamErrorBody(status: number, latencyMs: number) {
  return {
    ok: false,
    error: `上游服务返回 HTTP ${status}，请检查 base_url / model / api_key`,
    latency_ms: latencyMs,
  };
}

export function buildLlmTestFetchErrorBody(latencyMs: number) {
  return {
    ok: false,
    error: "连接测试失败，请检查网络或超时设置",
    latency_ms: latencyMs,
  };
}

export function extractLlmTestSample(json: LlmTestJson | null) {
  const sample = json?.choices?.[0]?.message?.content ?? "(无 content)";
  return sample.slice(0, 50);
}

export function buildLlmTestSuccessBody(latencyMs: number, json: LlmTestJson | null) {
  return {
    ok: true,
    latency_ms: latencyMs,
    sample: extractLlmTestSample(json),
  };
}
