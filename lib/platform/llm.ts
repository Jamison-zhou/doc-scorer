import { getConfig } from "./config";
import { decryptApiKey } from "./llm/apiKeyCrypto";
import { AnthropicLLMClient } from "./llm/anthropicClient";
import { MoonshotLLMClient } from "./llm/openaiCompatibleClient";
import { VisionGatingClient } from "./llm/visionGating";
export { AnthropicLLMClient } from "./llm/anthropicClient";
export type { AnthropicConfig } from "./llm/anthropicClient";
export { decryptApiKey, encryptApiKey } from "./llm/apiKeyCrypto";
export { MoonshotLLMClient } from "./llm/openaiCompatibleClient";
export type { MoonshotConfig } from "./llm/openaiCompatibleClient";
export { tryRepairJson } from "./llm/jsonRepair";

export interface LLMTraceContext {
  stage: string;
  seq?: number;
  runId?: string;
  contractVersion?: string;
}

export interface LLMVisionImage {
  /** mime type, e.g. "image/png" / "image/jpeg" */
  contentType: string;
  /** 纯 base64 字符串 (不带 data: prefix) */
  dataBase64: string;
}

export interface LLMCallOptions {
  system: string;
  user: string;
  jsonSchema?: object;
  maxTokens?: number;
  temperature?: number;
  timeout?: number;
  retries?: number;
  cacheKey?: string;
  traceContext?: LLMTraceContext;
  /** P5 Phase A 多模态: 用 OpenAI vision 协议 (image_url + data URI) 把图片附加到 user message */
  images?: LLMVisionImage[];
  /**
   * 当前模型是否支持 vision (图片输入)。
   * false (默认) 时即使 images 非空也不传图，只发文本 — 避免不支持 vision 的模型返回 404。
   * 由 createLLMFromActiveConfig() 从 LLMConfig.supports_vision 注入。
   */
  supportsVision?: boolean;
}

export interface LLMCallResult<T = unknown> {
  text: string;
  json?: T;
  usage: { input: number; output: number };
  elapsed_ms: number;
  cached: boolean;
  trace?: LLMTraceContext;
  /** Anthropic prompt cache 透传字段 (可选) */
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
}

export interface LLMClient {
  call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>>;
  /**
   * 当前 client 包装的模型是否支持图片输入 (vision).
   * 调用方 (worker / detector) 可以预先判断 — 不支持 vision 时跳过 textWithImageMarkers / images.
   * "看不见的图片占位"会让小模型脑补内容 (典型: 把 `[图片2]` 当成"我看到了图 2 内有 xxx").
   * 默认 false (向后兼容老 client / MockLLMClient).
   */
  readonly supportsVision?: boolean;
}

export function isLLMResultJson<T>(r: LLMCallResult<T>): r is LLMCallResult<T> & { json: T } {
  return r.json !== undefined;
}

// ===== Mock 实现 =====

export interface MockResponse {
  match: (opts: LLMCallOptions) => boolean;
  respond: (opts: LLMCallOptions) => { text: string; json?: unknown };
}

export class MockLLMClient implements LLMClient {
  private callCount = 0;

  constructor(private responses: MockResponse[]) {}

  async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    this.callCount++;
    const matched = this.responses.find((r) => r.match(opts));
    if (!matched) {
      throw new Error(
        `MockLLMClient: no mock match for stage=${opts.traceContext?.stage} user=${opts.user.slice(0, 50)}`
      );
    }
    const { text, json } = matched.respond(opts);
    return {
      text,
      json: json as T | undefined,
      usage: { input: opts.user.length / 4, output: text.length / 4 }, // 粗估
      elapsed_ms: 0,
      cached: false,
      trace: opts.traceContext,
    };
  }

  getCallCount(): number {
    return this.callCount;
  }
}

// ===== Factory：从 env 直接构造 client（Phase G 回归 + 单脚本调用用，无 DB 依赖）=====

/**
 * 从 env 构造 LLM client。读 LLM_PROVIDER（"xiaomi" | "moonshot"），
 * 然后用对应的 *_API_KEY / *_BASE_URL / *_DEFAULT_MODEL 三件套构造。
 * MoonshotLLMClient 实际是 OpenAI-compatible client，对 Xiaomi MiMo 同样适用。
 */
export function createLLMFromEnv(): LLMClient {
  const cfg = getConfig();
  if (cfg.defaultProvider === "xiaomi") {
    if (!cfg.xiaomi) throw new Error("未配置 XIAOMI_API_KEY (请检查 .env.local)");
    return new MoonshotLLMClient({
      apiKey: cfg.xiaomi.apiKey,
      baseUrl: cfg.xiaomi.baseUrl,
      defaultModel: cfg.xiaomi.defaultModel,
      providerName: "xiaomi",
    });
  }
  if (cfg.defaultProvider === "moonshot") {
    if (!cfg.moonshot) throw new Error("未配置 MOONSHOT_API_KEY (请检查 .env.local)");
    return new MoonshotLLMClient({
      apiKey: cfg.moonshot.apiKey,
      baseUrl: cfg.moonshot.baseUrl,
      defaultModel: cfg.moonshot.defaultModel,
      providerName: "moonshot",
    });
  }
  throw new Error(`未知的 LLM provider: ${cfg.defaultProvider} (期望 xiaomi 或 moonshot)`);
}

// ===== Factory：从 DB 读 active LLMConfig 构造 client（运行时主路径，需 DB）=====

export async function createLLMFromActiveConfig(): Promise<LLMClient> {
  const { db } = await import("./db");
  const cfg = getConfig();
  const active = await db.lLMConfig.findFirst({ where: { is_active: true } });
  if (!active) {
    throw new Error("数据库中没有激活的 LLM 配置 (请先运行 npm run db:seed,或在 /admin/llm 页面配置)");
  }
  const apiKey = decryptApiKey(active.api_key_encrypted, cfg.llmEncryption.key);
  const supportsVision = active.supports_vision ?? false;

  let inner: LLMClient;

  // 协议路由 (api_protocol): "anthropic" → AnthropicLLMClient; 其他 (默认 openai) → MoonshotLLMClient
  if (active.api_protocol === "anthropic") {
    inner = new AnthropicLLMClient({
      apiKey,
      baseUrl: active.base_url ?? "https://api.anthropic.com",
      defaultModel: active.model,
      defaultTemperature: active.temperature,
      defaultTimeoutMs: active.timeout_ms,
      providerName: active.provider,
    });
  } else {
    // OpenAI-compatible (默认): moonshot / xiaomi / openai / azure / deepseek / qwen / zhipu / 自定义 等
    // base_url 优先级: DB 显式配置 > 服务商默认 > xiaomi/moonshot fallback
    const baseUrl =
      active.base_url ??
      (active.provider === "moonshot"
        ? cfg.moonshot?.baseUrl ?? "https://api.moonshot.cn/v1"
        : active.provider === "xiaomi"
          ? cfg.xiaomi?.baseUrl ?? "https://api.xiaomimimo.com/v1"
          : null);
    if (!baseUrl) {
      throw new Error(
        `LLM 配置 "${active.name}" (provider=${active.provider}) 未指定 base_url,无法路由 OpenAI 兼容协议 (请在 /admin/llm 页面补全)`,
      );
    }
    inner = new MoonshotLLMClient({
      apiKey,
      baseUrl,
      defaultModel: active.model,
      defaultTemperature: active.temperature,
      defaultTimeoutMs: active.timeout_ms,
      providerName: active.provider,
    });
  }

  // VisionGatingClient 自动把 DB 里的 supports_vision 注入到每次 call()
  // supports_vision=false (默认) → 即使调用方传了 images 也不发给模型，安全回退纯文本
  return new VisionGatingClient(inner, supportsVision);
}
