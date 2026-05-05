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
  if (key.length !== 32) throw new Error(`Encryption key must be 32 bytes (got ${key.length})`);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString("base64");
}

export function decryptApiKey(encoded: string, base64Key: string): string {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error(`Encryption key must be 32 bytes`);
  const buf = Buffer.from(encoded, "base64");
  const iv = buf.subarray(0, 12);
  const authTag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

// ===== Moonshot 实现 =====

export class MoonshotLLMClient implements LLMClient {
  constructor(private cfg: MoonshotConfig) {}

  async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    const start = Date.now();
    const retries = opts.retries ?? 2;
    const timeoutMs = opts.timeout ?? this.cfg.defaultTimeoutMs ?? 30_000;

    let lastErr: Error | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      try {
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
                // P5 Phase A 多模态: 有 images → 用 vision content 数组,无 → 普通 string
                content:
                  opts.images && opts.images.length > 0
                    ? [
                        { type: "text", text: opts.user },
                        ...opts.images.map((img) => ({
                          type: "image_url" as const,
                          image_url: { url: `data:${img.contentType};base64,${img.dataBase64}` },
                        })),
                      ]
                    : opts.user,
              },
            ],
            temperature: opts.temperature ?? this.cfg.defaultTemperature ?? 0,
            max_tokens: opts.maxTokens,
            response_format: opts.jsonSchema ? { type: "json_object" } : undefined,
          }),
          signal: ac.signal,
        });
        clearTimeout(timer);

        if (!res.ok) {
          const body = await res.text();
          if (RETRYABLE_STATUS.has(res.status)) {
            // 可重试：记录 lastErr，让外层 for-loop 决定是否继续
            lastErr = new Error(`Moonshot ${res.status}: ${body}`);
            if (attempt < retries) {
              await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
              continue;
            }
            // 已达到 retries 上限，跳出循环 throw lastErr
            break;
          }
          // 不可重试（400/401/403 等）：抛 NonRetryableHTTPError 让 catch 识别后 re-throw
          throw new NonRetryableHTTPError(`Moonshot ${res.status}: ${body}`);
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
                  `[llm] jsonSchema 输出 parse 失败，启发式修复成功 (stage=${opts.traceContext?.stage ?? "?"})`
                );
              } catch {
                throw new NonRetryableHTTPError(
                  `LLM returned non-JSON despite jsonSchema (repair attempted): ${text.slice(0, 200)}`
                );
              }
            } else {
              throw new NonRetryableHTTPError(
                `LLM returned non-JSON despite jsonSchema: ${text.slice(0, 200)}`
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
          lastErr = new Error(`Moonshot timeout after ${timeoutMs}ms`);
        } else {
          lastErr = err;
        }
        // 网络错误（fetch 抛错 / abort）：重试
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
          continue;
        }
        // 已达上限，跳出循环
        break;
      }
    }
    throw lastErr ?? new Error("Moonshot: unknown failure");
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
    if (!cfg.xiaomi) throw new Error("XIAOMI_API_KEY not set");
    return new MoonshotLLMClient({
      apiKey: cfg.xiaomi.apiKey,
      baseUrl: cfg.xiaomi.baseUrl,
      defaultModel: cfg.xiaomi.defaultModel,
    });
  }
  if (cfg.defaultProvider === "moonshot") {
    if (!cfg.moonshot) throw new Error("MOONSHOT_API_KEY not set");
    return new MoonshotLLMClient({
      apiKey: cfg.moonshot.apiKey,
      baseUrl: cfg.moonshot.baseUrl,
      defaultModel: cfg.moonshot.defaultModel,
    });
  }
  throw new Error(`Unknown provider: ${cfg.defaultProvider}`);
}

// ===== Anthropic Messages API 实现 =====

export interface AnthropicConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  defaultTemperature?: number;
  defaultTimeoutMs?: number;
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

  async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    const start = Date.now();
    const retries = opts.retries ?? 2;
    const timeoutMs = opts.timeout ?? this.cfg.defaultTimeoutMs ?? 30_000;

    let lastErr: Error | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      try {
        // Anthropic 多模态: image content block { type: "image", source: { type: "base64", media_type, data } }
        const userContent =
          opts.images && opts.images.length > 0
            ? [
                { type: "text", text: opts.user },
                ...opts.images.map((img) => ({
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
          if (RETRYABLE_STATUS.has(res.status)) {
            lastErr = new Error(`Anthropic ${res.status}: ${body}`);
            if (attempt < retries) {
              await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
              continue;
            }
            break;
          }
          throw new NonRetryableHTTPError(`Anthropic ${res.status}: ${body}`);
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
                  `[llm/anthropic] jsonSchema 输出 parse 失败,启发式修复成功 (stage=${opts.traceContext?.stage ?? "?"})`
                );
              } catch {
                throw new NonRetryableHTTPError(
                  `Anthropic returned non-JSON despite jsonSchema (repair attempted): ${text.slice(0, 200)}`
                );
              }
            } else {
              throw new NonRetryableHTTPError(
                `Anthropic returned non-JSON despite jsonSchema: ${text.slice(0, 200)}`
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
        lastErr = err.name === "AbortError" ? new Error(`Anthropic timeout after ${timeoutMs}ms`) : err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
          continue;
        }
        break;
      }
    }
    throw lastErr ?? new Error("Anthropic: unknown failure");
  }
}

// ===== Factory：从 DB 读 active LLMConfig 构造 client（运行时主路径，需 DB）=====

export async function createLLMFromActiveConfig(): Promise<LLMClient> {
  const { db } = await import("./db");
  const cfg = getConfig();
  const active = await db.lLMConfig.findFirst({ where: { is_active: true } });
  if (!active) {
    throw new Error("No active LLMConfig in DB. Run `npm run db:seed` first.");
  }
  const apiKey = decryptApiKey(active.api_key_encrypted, cfg.llmEncryption.key);

  // 协议路由 (api_protocol): "anthropic" → AnthropicLLMClient; 其他 (默认 openai) → MoonshotLLMClient
  if (active.api_protocol === "anthropic") {
    return new AnthropicLLMClient({
      apiKey,
      baseUrl: active.base_url ?? "https://api.anthropic.com",
      defaultModel: active.model,
      defaultTemperature: active.temperature,
      defaultTimeoutMs: active.timeout_ms,
    });
  }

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
      `LLMConfig ${active.name}: provider=${active.provider} 未指定 base_url,无法路由 OpenAI 兼容协议`,
    );
  }
  return new MoonshotLLMClient({
    apiKey,
    baseUrl,
    defaultModel: active.model,
    defaultTemperature: active.temperature,
    defaultTimeoutMs: active.timeout_ms,
  });
}
