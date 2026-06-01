import type { LLMCallOptions, LLMCallResult, LLMClient } from "../llm";
import { NonRetryableHTTPError, RETRYABLE_STATUS, humanizeLLMError } from "./httpErrors";
import { tryRepairJson } from "./jsonRepair";
import { forceTimeoutForModel } from "./modelCompatibility";
import { buildAnthropicUserContent } from "./visionContent";

export interface AnthropicConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  defaultTemperature?: number;
  defaultTimeoutMs?: number;
  /** 实际 provider 名(显示用),不设默认 "Anthropic"。 */
  providerName?: string;
}

export class AnthropicLLMClient implements LLMClient {
  constructor(private cfg: AnthropicConfig) {}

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
        const userContent = buildAnthropicUserContent({
          user: opts.user,
          images: opts.images,
          supportsVision: opts.supportsVision,
          provider,
          stage: opts.traceContext?.stage,
          logPrefix: "[llm/anthropic]",
        });

        const res = await fetch(`${this.cfg.baseUrl}/v1/messages`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": this.cfg.apiKey,
            "anthropic-version": "2023-06-01",
            "anthropic-beta": "prompt-caching-2024-07-31",
          },
          body: JSON.stringify({
            model: this.cfg.defaultModel,
            max_tokens: opts.maxTokens ?? 4096,
            temperature: opts.temperature ?? this.cfg.defaultTemperature ?? 0,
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
