/**
 * /admin/llm —— P-6 LLM 配置 (Server Component, P4 Phase 5 真 db CRUD)
 *
 * 数据来自 db.lLMConfig.findMany;api_key 解密后 mask 显示。
 * 完整 CRUD 由 LLMConfigView (Client) 处理 (4 个 API + activate/test)。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { decryptApiKey } from "@/lib/platform/llm";
import { getConfig } from "@/lib/platform/config";
import { LLMConfigView, type LLMConfigItem } from "@/components/admin/LLMConfigView";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";

export const revalidate = 30;

function maskKey(key: string): string {
  if (!key) return "(空)";
  if (key.length <= 8) return "(隐藏)";
  return `${key.slice(0, 4)}····················${key.slice(-4)}`;
}

export default async function LLMConfigPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:llm")) redirect("/");
  let cfg: ReturnType<typeof getConfig> | null = null;
  let configError: string | null = null;
  try {
    cfg = getConfig();
  } catch (e) {
    configError = e instanceof Error ? e.message : "config load failed";
  }

  const list = await db.lLMConfig.findMany({ orderBy: { updated_at: "desc" } });

  const items: LLMConfigItem[] = list.map((c) => {
    let masked = "(无 encryption key 无法解析)";
    if (cfg) {
      try {
        const plain = decryptApiKey(c.api_key_encrypted, cfg.llmEncryption.key);
        masked = maskKey(plain);
      } catch {
        masked = "(解密失败 — encryption key 不匹配?)";
      }
    }
    return {
      id: c.id,
      name: c.name,
      provider: c.provider,
      api_protocol: c.api_protocol,
      base_url: c.base_url,
      model: c.model,
      temperature: c.temperature,
      timeout_ms: c.timeout_ms,
      retries: c.retries,
      is_active: c.is_active,
      supports_vision: c.supports_vision,
      api_key_masked: masked,
      updated_by: c.updated_by,
      updated_at: c.updated_at.toISOString(),
    };
  });

  return <LLMConfigView items={items} configError={configError} />;
}
