import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { getConfig } from "./config";

export interface LLMTraceContext {
  stage: string;
  seq?: number;
  runId?: string;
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
}

export interface LLMCallResult<T = unknown> {
  text: string;
  json?: T;
  usage: { input: number; output: number };
  elapsed_ms: number;
  cached: boolean;
  trace?: LLMTraceContext;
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
              { role: "user", content: opts.user },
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
          } catch (e) {
            // JSON 解析失败 → non-retryable（重试也是同样输出）
            throw new NonRetryableHTTPError(
              `LLM returned non-JSON despite jsonSchema: ${text.slice(0, 200)}`
            );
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

// ===== Factory：从 DB 读 active LLMConfig 构造 client（运行时主路径，需 DB）=====

export async function createLLMFromActiveConfig(): Promise<LLMClient> {
  const { db } = await import("./db");
  const cfg = getConfig();
  const active = await db.lLMConfig.findFirst({ where: { is_active: true } });
  if (!active) {
    throw new Error("No active LLMConfig in DB. Run `npm run db:seed` first.");
  }
  const apiKey = decryptApiKey(active.api_key_encrypted, cfg.llmEncryption.key);

  // OpenAI-compatible providers：moonshot / xiaomi 共用同一 client class（仅 base URL 不同）
  if (active.provider === "moonshot") {
    return new MoonshotLLMClient({
      apiKey,
      baseUrl: active.base_url ?? cfg.moonshot?.baseUrl ?? "https://api.moonshot.cn/v1",
      defaultModel: active.model,
      defaultTemperature: active.temperature,
      defaultTimeoutMs: active.timeout_ms,
    });
  }
  if (active.provider === "xiaomi") {
    return new MoonshotLLMClient({
      apiKey,
      baseUrl: active.base_url ?? cfg.xiaomi?.baseUrl ?? "https://api.xiaomimimo.com/v1",
      defaultModel: active.model,
      defaultTemperature: active.temperature,
      defaultTimeoutMs: active.timeout_ms,
    });
  }
  throw new Error(`Unsupported provider: ${active.provider} (supported: moonshot, xiaomi)`);
}
