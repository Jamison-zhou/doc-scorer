/**
 * /admin/llm —— P-6 LLM 配置 (Server Component, P4 Phase 3 placeholder)
 *
 * 本轮:从 .env (lib/platform/config) 读现状只读展示。
 * 完整 LLMConfig 表 + provider CRUD + 测试连接 + 配额追踪由 P5 实现
 * (plan Task 22-23)。
 *
 * 暴露:
 *   - 当前激活 provider (LLM_PROVIDER 或自动 fallback)
 *   - 各 provider 配置状态 (有 key / 无 key / endpoint / model)
 *   - api_key 永远只显示前/后 4 字符,不返回明文
 */

import { getConfig } from "@/lib/platform/config";
import { LLMConfigView, type ProviderInfo } from "@/components/admin/LLMConfigView";

// 配置只读 (.env), 10min cache (.env 改动需要重启)
export const revalidate = 600;

function maskKey(key: string): string {
  if (!key) return "(未配置)";
  if (key.length <= 8) return key;
  return `${key.slice(0, 4)}····················${key.slice(-4)}`;
}

export default async function LLMConfigPage() {
  let config: ReturnType<typeof getConfig> | null = null;
  let configError: string | null = null;
  try {
    config = getConfig();
  } catch (e) {
    configError = e instanceof Error ? e.message : "config load failed";
  }

  const providers: ProviderInfo[] = [];

  if (config?.xiaomi) {
    providers.push({
      id: "xiaomi",
      name: "Xiaomi MiMo",
      org: "小米 · 内部模型平台",
      endpoint: config.xiaomi.baseUrl,
      model: config.xiaomi.defaultModel,
      keyMasked: maskKey(config.xiaomi.apiKey),
      active: config.defaultProvider === "xiaomi",
      role: "默认主链路 · 大上下文优势",
    });
  } else {
    providers.push({
      id: "xiaomi",
      name: "Xiaomi MiMo",
      org: "小米 · 内部模型平台",
      endpoint: "—",
      model: "—",
      keyMasked: "(未配置 XIAOMI_API_KEY)",
      active: false,
      role: "未启用",
    });
  }

  if (config?.moonshot) {
    providers.push({
      id: "moonshot",
      name: "Moonshot Kimi",
      org: "Moonshot AI",
      endpoint: config.moonshot.baseUrl,
      model: config.moonshot.defaultModel,
      keyMasked: maskKey(config.moonshot.apiKey),
      active: config.defaultProvider === "moonshot",
      role: "长上下文兜底 / 备用",
    });
  } else {
    providers.push({
      id: "moonshot",
      name: "Moonshot Kimi",
      org: "Moonshot AI",
      endpoint: "—",
      model: "—",
      keyMasked: "(未配置 MOONSHOT_API_KEY)",
      active: false,
      role: "未启用",
    });
  }

  return (
    <LLMConfigView
      providers={providers}
      defaultProvider={config?.defaultProvider ?? "xiaomi"}
      configError={configError}
    />
  );
}
