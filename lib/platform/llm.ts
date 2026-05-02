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
