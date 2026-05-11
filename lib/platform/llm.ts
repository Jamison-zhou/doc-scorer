import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { getConfig } from "./config";

export interface LLMTraceContext {
  stage: string;
  seq?: number;
  runId?: string;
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

// ===== Moonshot 实现 =====

export interface MoonshotConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  defaultTemperature?: number;
  defaultTimeoutMs?: number;
  /**
   * 实际 provider 名称(如 "xiaomi" / "moonshot" / "openai" / "deepseek")
   * 用于错误消息显示。MoonshotLLMClient 是 OpenAI-compatible client 的复用,
   * 类名是历史遗留,实际不限于 Moonshot — 此字段让错误信息能正确指向真实 provider。
   * 不设时显示 "LLM"。
   */
  providerName?: string;
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

/**
 * 不可重试错误的标识 class。
 * 4xx (除 408/429) 一定是请求本身有问题，重试无意义；catch 时识别后直接 re-throw。
 * 这个 class 是为了区分"我们自己 throw 的 HTTP 状态错误"与"fetch 网络层错误"。
 */
class NonRetryableHTTPError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryableHTTPError";
  }
}

/**
 * 把 LLM 服务返回的英文错误体翻译为中文友好信息 + 保留英文原文便于排错。
 * 用法:`${provider} 调用失败 (HTTP ${status}): ${humanizeLLMError(status, body)}`
 *
 * 设计:
 *   - 中文优先, 让运维 / 用户一眼看懂大类原因
 *   - 关键场景做模糊匹配 (image input / auth / rate / quota), 兜底保留原文
 *   - 原文 (body) 作为括号附加, 截断到 200 字符防长 JSON 占满 error_message 列
 */
function humanizeLLMError(status: number, body: string): string {
  const lower = body.toLowerCase();
  const tail = body.length > 200 ? body.slice(0, 200) + "..." : body;

  // 401 / 403: 认证类
  if (status === 401 || status === 403) {
    if (lower.includes("invalid") && lower.includes("key")) {
      return `API key 无效或已过期 (原文: ${tail})`;
    }
    return `认证失败, 请检查 API key 是否正确 (原文: ${tail})`;
  }

  // 404: 路径 / endpoint 类
  if (status === 404) {
    if (lower.includes("image input") || lower.includes("vision") || lower.includes("multimodal")) {
      return `当前模型不支持图像输入。请在 /admin/llm 取消勾选"支持图像输入", 或切换到支持多模态的模型 (原文: ${tail})`;
    }
    if (lower.includes("model") && lower.includes("not")) {
      return `模型不存在或不可用, 请检查模型名称 (原文: ${tail})`;
    }
    return `API 路径或资源不存在, 请检查 base_url 配置 (原文: ${tail})`;
  }

  // 429: 限流
  if (status === 429) {
    if (lower.includes("quota") || lower.includes("balance") || lower.includes("insufficient")) {
      return `账户额度不足或欠费, 请充值或联系运维 (原文: ${tail})`;
    }
    return `调用频率超限, 请稍后重试 (原文: ${tail})`;
  }

  // 400: 请求格式 / 参数
  if (status === 400) {
    if (lower.includes("token") && (lower.includes("max") || lower.includes("exceed") || lower.includes("limit"))) {
      return `请求超过模型 token 上限, 文档可能过长 (原文: ${tail})`;
    }
    if (lower.includes("invalid") && lower.includes("json")) {
      return `请求 JSON 格式错误 (原文: ${tail})`;
    }
    return `请求参数错误 (原文: ${tail})`;
  }

  // 5xx: 服务端
  if (status >= 500 && status < 600) {
    return `LLM 服务暂时不可用 (HTTP ${status}), 请稍后重试 (原文: ${tail})`;
  }

  // 408: 超时
  if (status === 408) {
    return `LLM 调用超时, 请稍后重试 (原文: ${tail})`;
  }

  // 兜底: 原文带过去
  return tail;
}

/**
 * 启发式修复 LLM 给的"几乎合法"JSON。专治两类常见翻车:
 *   1. 外层包了 ```json ... ``` markdown fence
 *   2. 字符串值里嵌入了未转义的 ASCII 双引号(模型抄了原文档里的引号但没 escape)
 *      例: "name": "通知中心-新增"操作日志"" → "name": "通知中心-新增\"操作日志\""
 *
 * 修复策略: 单次扫描 + 前瞻 — 在 string 内遇到 `"`,看下一个非空白字符:
 *   是 `,` `}` `]` `:` 或 EOF → 真正的 string 结尾
 *   否则 → 嵌入引号,替换为 `\"`
 *
 * 修复成功返回新串,失败返回 null。
 */
export function tryRepairJson(text: string): string | null {
  let s = text.trim();
  // 1. 剥 markdown fence
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");
  // 2. 截到第一个 `{` 或 `[` 开始
  const firstObj = s.indexOf("{");
  const firstArr = s.indexOf("[");
  const start =
    firstObj === -1 ? firstArr : firstArr === -1 ? firstObj : Math.min(firstObj, firstArr);
  if (start === -1) return null;
  s = s.slice(start);

  // 3. 扫一遍,修嵌入引号
  let out = "";
  let inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === "\\" && inStr) {
      // 转义序列原样保留两个字符
      out += c + (s[i + 1] ?? "");
      i++;
      continue;
    }
    if (c === '"') {
      if (!inStr) {
        inStr = true;
        out += c;
      } else {
        // 前瞻找下一个非空白字符
        let j = i + 1;
        while (j < s.length && /\s/.test(s[j]!)) j++;
        const next = s[j];
        if (next === "," || next === "}" || next === "]" || next === ":" || next === undefined) {
          inStr = false;
          out += c;
        } else {
          out += '\\"';
        }
      }
    } else {
      out += c;
    }
  }

  try {
    JSON.parse(out);
    return out;
  } catch {
    return null;
  }
}

// ===== API Key AES 加密 =====

export function encryptApiKey(plaintext: string, base64Key: string): string {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error(`加密 key 必须是 32 字节 (实际 ${key.length} 字节,请检查 LLM_KEY_ENCRYPTION_KEY)`);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString("base64");
}

export function decryptApiKey(encoded: string, base64Key: string): string {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error(`加密 key 必须是 32 字节 (请检查 LLM_KEY_ENCRYPTION_KEY)`);
  const buf = Buffer.from(encoded, "base64");
  const iv = buf.subarray(0, 12);
  const authTag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

// ===== model 兼容性: 某些模型有特殊约束 =====
//
// 已知 Kimi K2.x 系列 (kimi-k2.6 / kimi-k2.5 / kimi-k2-thinking):
//   - 默认启用 thinking, 1500 字输入要思考 270s, 不适合我们的批量审稿场景
//   - 我们的场景 (结构化抽取 + 章节审稿) 完全不需要多步推理 / tool 调用
//   - 自动塞 thinking: { type: "disabled" } 关闭思考 → 270s → 18s (15× 提速)
//   - thinking 禁用后, K2.6 要求 temperature=0.6 (非 1, 启用 thinking 时才是 1)
//
// 历史尝试 (留作记录, 不要回退):
//   - temperature=0 → HTTP 400 "invalid temperature: only 1 is allowed"
//   - temperature=1 + thinking 启用 → 跑通但 270s 太慢
//   - thinking 禁用 + temperature=0.6 → 18s ✓
const REASONING_MODEL_REGEX = /^kimi-k2/i;
const REASONING_DISABLED_THINKING_TEMP = 0.6; // K2.x 禁用 thinking 时硬性要求 0.6

function forceTemperatureForModel(
  model: string,
  requested: number,
  provider: string,
  stage: string | undefined,
): number {
  if (REASONING_MODEL_REGEX.test(model) && requested !== REASONING_DISABLED_THINKING_TEMP) {
    console.warn(
      `[llm] ${provider} model "${model}" (thinking disabled) 要求 temperature=${REASONING_DISABLED_THINKING_TEMP}, 强制覆盖 ${requested} → ${REASONING_DISABLED_THINKING_TEMP} (stage=${stage ?? "?"})`,
    );
    return REASONING_DISABLED_THINKING_TEMP;
  }
  return requested;
}

/** K2.x 系列禁用 thinking 后耗时回归正常 (18s 级), 不需要特殊 timeout 兜底了, 沿用 detector / config 值 */
function forceTimeoutForModel(
  _model: string,
  requested: number,
  _provider: string,
  _stage: string | undefined,
): number {
  return requested;
}

/** 是否需要塞 thinking: { type: "disabled" } body 字段 */
function shouldDisableThinking(model: string): boolean {
  return REASONING_MODEL_REGEX.test(model);
}

// ===== Moonshot 实现 =====

export class MoonshotLLMClient implements LLMClient {
  constructor(private cfg: MoonshotConfig) {}

  /** 错误消息里展示的 provider 标签,如 "Xiaomi" / "Moonshot" / "OpenAI"。默认 "LLM"。 */
  private get providerLabel(): string {
    const name = this.cfg.providerName?.trim();
    if (!name) return "LLM";
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    const start = Date.now();
    const retries = opts.retries ?? 2;
    const requestedTimeout = opts.timeout ?? this.cfg.defaultTimeoutMs ?? 30_000;
    const provider = this.providerLabel;
    // model-aware timeout 兜底: reasoning 模型自动放宽到 ≥ 180s, 避免 detector 硬编码 60s 卡死
    const timeoutMs = forceTimeoutForModel(
      this.cfg.defaultModel,
      requestedTimeout,
      provider,
      opts.traceContext?.stage,
    );

    let lastErr: Error | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      try {
        // P5 Phase A 多模态: 只在 supportsVision=true 且 images 非空时才附图。
        // supportsVision 默认 false → 不支持 vision 的模型(如小米 mimo-v2.5-pro)安全回退到纯文本。
        const useImages = opts.supportsVision === true && opts.images && opts.images.length > 0;
        if (opts.images && opts.images.length > 0 && !opts.supportsVision) {
          console.warn(
            `[llm] ${provider} supportsVision=false,跳过 ${opts.images.length} 张图片 (stage=${opts.traceContext?.stage ?? "?"})`,
          );
        }
        const res = await fetch(`${this.cfg.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.cfg.apiKey}`,
          },
          body: JSON.stringify({
            model: this.cfg.defaultModel,
            messages: [
              { role: "system", content: opts.system },
              {
                role: "user",
                // P5 Phase A 多模态: 有 images 且支持 vision → vision content 数组,否则 → 普通 string
                content:
                  useImages
                    ? [
                        { type: "text", text: opts.user },
                        ...opts.images!.map((img) => ({
                          type: "image_url" as const,
                          image_url: { url: `data:${img.contentType};base64,${img.dataBase64}` },
                        })),
                      ]
                    : opts.user,
              },
            ],
            // model-aware temperature 兜底: 某些 reasoning 模型 (Kimi K2.x 系列) 硬性要求 temperature=1,
            // 设 0 会返 HTTP 400 "invalid temperature: only 1 is allowed for this model"。
            // 这类模型 reasoning 自身已经 deterministic, temperature=1 不影响输出稳定性。
            // detector 层一律传 temperature=0 (历史可重复性假设), client 在此层做兼容覆盖。
            temperature: forceTemperatureForModel(
              this.cfg.defaultModel,
              opts.temperature ?? this.cfg.defaultTemperature ?? 0,
              provider,
              opts.traceContext?.stage,
            ),
            max_tokens: opts.maxTokens,
            response_format: opts.jsonSchema ? { type: "json_object" } : undefined,
            // Kimi K2.x 系列默认开启 thinking, 文档审稿场景不需要多步推理, 自动关闭以省 15× 耗时。
            // 此字段对 OpenAI / 其他厂商无副作用 (会被忽略)。
            ...(shouldDisableThinking(this.cfg.defaultModel)
              ? { thinking: { type: "disabled" } }
              : {}),
          }),
          signal: ac.signal,
        });
        clearTimeout(timer);

        if (!res.ok) {
          const body = await res.text();
          const humanized = humanizeLLMError(res.status, body);
          if (RETRYABLE_STATUS.has(res.status)) {
            // 可重试:记录 lastErr,让外层 for-loop 决定是否继续
            lastErr = new Error(`${provider} 调用失败 (HTTP ${res.status},可重试): ${humanized}`);
            if (attempt < retries) {
              await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
              continue;
            }
            // 已达到 retries 上限,跳出循环 throw lastErr
            break;
          }
          // 不可重试(400/401/403 等):抛 NonRetryableHTTPError 让 catch 识别后 re-throw
          throw new NonRetryableHTTPError(`${provider} 调用失败 (HTTP ${res.status}): ${humanized}`);
        }

        const data = (await res.json()) as {
          choices: Array<{ message: { content: string } }>;
          usage: { prompt_tokens: number; completion_tokens: number };
        };
        const text = data.choices[0]?.message?.content ?? "";
        let json: T | undefined;
        if (opts.jsonSchema) {
          try {
            json = JSON.parse(text) as T;
          } catch {
            // 第一次失败 → 尝试启发式修复(剥 ```json fence + escape 嵌入引号)
            const repaired = tryRepairJson(text);
            if (repaired !== null) {
              try {
                json = JSON.parse(repaired) as T;
                console.warn(
                  `[llm] ${provider} 返回的 JSON 解析失败,启发式修复成功 (stage=${opts.traceContext?.stage ?? "?"})`
                );
              } catch {
                throw new NonRetryableHTTPError(
                  `${provider} 返回了非 JSON 内容 (尽管要求了 jsonSchema,启发式修复也失败): ${text.slice(0, 200)}`
                );
              }
            } else {
              throw new NonRetryableHTTPError(
                `${provider} 返回了非 JSON 内容 (尽管要求了 jsonSchema): ${text.slice(0, 200)}`
              );
            }
          }
        }
        return {
          text,
          json,
          usage: { input: data.usage.prompt_tokens, output: data.usage.completion_tokens },
          elapsed_ms: Date.now() - start,
          cached: false,
          trace: opts.traceContext,
        };
      } catch (e) {
        clearTimeout(timer);
        // 不可重试错误：直接 re-throw 终止循环
        if (e instanceof NonRetryableHTTPError) {
          throw e;
        }
        const err = e as Error;
        if (err.name === "AbortError") {
          lastErr = new Error(`${provider} 请求超时 (${timeoutMs}ms)`);
        } else {
          lastErr = err;
        }
        // 网络错误(fetch 抛错 / abort):重试
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
          continue;
        }
        // 已达上限,跳出循环
        break;
      }
    }
    throw lastErr ?? new Error(`${provider} 调用失败 (未知错误)`);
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

// ===== Anthropic Messages API 实现 =====

export interface AnthropicConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  defaultTemperature?: number;
  defaultTimeoutMs?: number;
  /** 实际 provider 名(显示用),不设默认 "Anthropic"。 */
  providerName?: string;
}

/**
 * Anthropic Messages API client (https://docs.anthropic.com/en/api/messages)
 * 不引入 @anthropic-ai/sdk,直接用 fetch 调 REST API。
 * 重试 / 超时策略复用 RETRYABLE_STATUS / NonRetryableHTTPError。
 *
 * ## Prompt Caching (cache_control: ephemeral)
 * system prompt 使用 cache_control: { type: "ephemeral" }，Anthropic 会在
 * 5 分钟内缓存该 prompt prefix。
 * - 首次调用: cache_creation_input_tokens > 0，全价计费
 * - 后续命中: cache_read_input_tokens > 0，输入 token 节省约 90%
 * - 适用场景: 检测主流程同一 system prompt 跑多个文档（每批次首文档建 cache，
 *   后续文档均可命中，5 分钟内有效）
 * - 需要在请求头加 anthropic-beta: prompt-caching-2024-07-31
 */
export class AnthropicLLMClient implements LLMClient {
  constructor(private cfg: AnthropicConfig) {}

  /** 错误消息里展示的 provider 标签,默认 "Anthropic"。 */
  private get providerLabel(): string {
    const name = this.cfg.providerName?.trim();
    if (!name) return "Anthropic";
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    const start = Date.now();
    const retries = opts.retries ?? 2;
    const requestedTimeout = opts.timeout ?? this.cfg.defaultTimeoutMs ?? 30_000;
    const provider = this.providerLabel;
    // model-aware timeout 兜底: reasoning 模型自动放宽到 ≥ 180s, 避免 detector 硬编码 60s 卡死
    const timeoutMs = forceTimeoutForModel(
      this.cfg.defaultModel,
      requestedTimeout,
      provider,
      opts.traceContext?.stage,
    );

    let lastErr: Error | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      try {
        // Anthropic 多模态: image content block { type: "image", source: { type: "base64", media_type, data } }
        // 只在 supportsVision=true 且 images 非空时才附图(与 MoonshotLLMClient 保持一致)。
        const useImages = opts.supportsVision === true && opts.images && opts.images.length > 0;
        if (opts.images && opts.images.length > 0 && !opts.supportsVision) {
          console.warn(
            `[llm/anthropic] ${provider} supportsVision=false,跳过 ${opts.images.length} 张图片 (stage=${opts.traceContext?.stage ?? "?"})`,
          );
        }
        const userContent =
          useImages
            ? [
                { type: "text", text: opts.user },
                ...opts.images!.map((img) => ({
                  type: "image" as const,
                  source: {
                    type: "base64" as const,
                    media_type: img.contentType,
                    data: img.dataBase64,
                  },
                })),
              ]
            : opts.user;

        const res = await fetch(`${this.cfg.baseUrl}/v1/messages`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": this.cfg.apiKey,
            "anthropic-version": "2023-06-01",
            // 启用 prompt caching beta（cache_control: ephemeral 需要此 header）
            "anthropic-beta": "prompt-caching-2024-07-31",
          },
          body: JSON.stringify({
            model: this.cfg.defaultModel,
            // Anthropic 要求 max_tokens 必填,默认给 4096
            max_tokens: opts.maxTokens ?? 4096,
            temperature: opts.temperature ?? this.cfg.defaultTemperature ?? 0,
            // system 用 content blocks 数组 + cache_control: ephemeral
            // 5 分钟内重复相同 system prompt 可命中 cache，省约 90% 输入 token
            system: [
              {
                type: "text",
                text: opts.system,
                cache_control: { type: "ephemeral" },
              },
            ],
            messages: [{ role: "user", content: userContent }],
          }),
          signal: ac.signal,
        });
        clearTimeout(timer);

        if (!res.ok) {
          const body = await res.text();
          const humanized = humanizeLLMError(res.status, body);
          if (RETRYABLE_STATUS.has(res.status)) {
            lastErr = new Error(`${provider} 调用失败 (HTTP ${res.status},可重试): ${humanized}`);
            if (attempt < retries) {
              await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
              continue;
            }
            break;
          }
          throw new NonRetryableHTTPError(`${provider} 调用失败 (HTTP ${res.status}): ${humanized}`);
        }

        // Anthropic response: { content: [...], usage: { input_tokens, output_tokens,
        //   cache_creation_input_tokens?, cache_read_input_tokens? } }
        const data = (await res.json()) as {
          content: Array<{ type: string; text?: string }>;
          usage: {
            input_tokens: number;
            output_tokens: number;
            cache_creation_input_tokens?: number;
            cache_read_input_tokens?: number;
          };
        };
        const text = data.content
          .filter((b) => b.type === "text" && typeof b.text === "string")
          .map((b) => b.text!)
          .join("");

        // 观测 prompt cache 命中情况
        const cacheCreation = data.usage.cache_creation_input_tokens ?? 0;
        const cacheRead = data.usage.cache_read_input_tokens ?? 0;
        if (cacheCreation > 0) {
          console.log(
            `[llm/anthropic] prompt cache 已建立: cache_creation_input_tokens=${cacheCreation} (stage=${opts.traceContext?.stage ?? "?"})`
          );
        } else if (cacheRead > 0) {
          console.log(
            `[llm/anthropic] prompt cache 命中: cache_read_input_tokens=${cacheRead}, 节省约 ${Math.round(cacheRead * 0.9)} tokens (stage=${opts.traceContext?.stage ?? "?"})`
          );
        }

        let json: T | undefined;
        if (opts.jsonSchema) {
          try {
            json = JSON.parse(text) as T;
          } catch {
            const repaired = tryRepairJson(text);
            if (repaired !== null) {
              try {
                json = JSON.parse(repaired) as T;
                console.warn(
                  `[llm/anthropic] ${provider} 返回的 JSON 解析失败,启发式修复成功 (stage=${opts.traceContext?.stage ?? "?"})`
                );
              } catch {
                throw new NonRetryableHTTPError(
                  `${provider} 返回了非 JSON 内容 (尽管要求了 jsonSchema,启发式修复也失败): ${text.slice(0, 200)}`
                );
              }
            } else {
              throw new NonRetryableHTTPError(
                `${provider} 返回了非 JSON 内容 (尽管要求了 jsonSchema): ${text.slice(0, 200)}`
              );
            }
          }
        }

        return {
          text,
          json,
          usage: { input: data.usage.input_tokens, output: data.usage.output_tokens },
          elapsed_ms: Date.now() - start,
          cached: false,
          trace: opts.traceContext,
          ...(cacheCreation > 0 && { cache_creation_input_tokens: cacheCreation }),
          ...(cacheRead > 0 && { cache_read_input_tokens: cacheRead }),
        };
      } catch (e) {
        clearTimeout(timer);
        if (e instanceof NonRetryableHTTPError) throw e;
        const err = e as Error;
        lastErr = err.name === "AbortError" ? new Error(`${provider} 请求超时 (${timeoutMs}ms)`) : err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
          continue;
        }
        break;
      }
    }
    throw lastErr ?? new Error(`${provider} 调用失败 (未知错误)`);
  }
}

// ===== VisionGatingClient: 从 DB config 自动注入 supportsVision =====

/**
 * 薄包装层。把 DB 里 supports_vision 字段的值自动注入到每次 call() 的 opts.supportsVision。
 * 调用方 (d0_holisticReview / pipeline) 无需改动 — 传 images 就行，不支持 vision 时自动
 * 降级纯文本，内层 MoonshotLLMClient / AnthropicLLMClient 会 warn 并跳过图片。
 */
class VisionGatingClient implements LLMClient {
  /** 暴露给调用方 — 调用前判断是否能传 images / [图片N] 占位文本 */
  readonly supportsVision: boolean;

  constructor(
    private inner: LLMClient,
    supportsVision: boolean,
  ) {
    this.supportsVision = supportsVision;
  }

  call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    return this.inner.call<T>({ ...opts, supportsVision: this.supportsVision });
  }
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
