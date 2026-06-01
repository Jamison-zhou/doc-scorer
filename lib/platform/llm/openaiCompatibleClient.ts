import type { LLMCallOptions, LLMCallResult, LLMClient } from "../llm";
import { NonRetryableHTTPError, RETRYABLE_STATUS, humanizeLLMError } from "./httpErrors";
import { tryRepairJson } from "./jsonRepair";
import {
  forceTemperatureForModel,
  forceTimeoutForModel,
  shouldDisableThinking,
} from "./modelCompatibility";
import { buildOpenAIUserContent } from "./visionContent";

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

export class MoonshotLLMClient implements LLMClient {
  constructor(private cfg: MoonshotConfig) {}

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
        const userContent = buildOpenAIUserContent({
          user: opts.user,
          images: opts.images,
          supportsVision: opts.supportsVision,
          provider,
          stage: opts.traceContext?.stage,
          logPrefix: "[llm]",
        });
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
                content: userContent,
              },
            ],
            temperature: forceTemperatureForModel(
              this.cfg.defaultModel,
              opts.temperature ?? this.cfg.defaultTemperature ?? 0,
              provider,
              opts.traceContext?.stage,
            ),
            max_tokens: opts.maxTokens,
            response_format: opts.jsonSchema ? { type: "json_object" } : undefined,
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
          choices: Array<{ message: { content: string } }>;
          usage: { prompt_tokens: number; completion_tokens: number };
        };
        const text = data.choices[0]?.message?.content ?? "";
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
        if (e instanceof NonRetryableHTTPError) {
          throw e;
        }
        const err = e as Error;
        if (err.name === "AbortError") {
          lastErr = new Error(`${provider} 请求超时 (${timeoutMs}ms)`);
        } else {
          lastErr = err;
        }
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
