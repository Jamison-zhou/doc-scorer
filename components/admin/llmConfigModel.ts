import type { LLMConfigItem, LLMTestResult } from "./llmConfigTypes";

export function countActiveConfigs(items: LLMConfigItem[]): number {
  return items.filter((item) => item.is_active).length;
}

export function getApiProtocolMeta(apiProtocol: string): { label: string; title: string } {
  return apiProtocol === "anthropic"
    ? { label: "Anthropic API", title: "Anthropic Messages API" }
    : { label: "OpenAI API", title: "OpenAI 兼容协议" };
}

export function formatParameterSummary(config: LLMConfigItem): string {
  return `温度 ${config.temperature} / 超时 ${config.timeout_ms}ms / 重试 ${config.retries}`;
}

export function canActivateConfig(config: LLMConfigItem, busyId: string | null): boolean {
  return !config.is_active && busyId !== config.id;
}

export function canDeleteConfig(config: LLMConfigItem, busyId: string | null): boolean {
  return !config.is_active && busyId !== config.id;
}

export function formatTestResultSummary(result: LLMTestResult): { ok: boolean; text: string } {
  if (result.ok) {
    return { ok: true, text: `✓ ${result.latency_ms}ms · ${result.sample}` };
  }
  return { ok: false, text: `✗ ${result.error}` };
}
