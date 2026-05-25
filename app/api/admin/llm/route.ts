/**
 * GET  /api/admin/llm —— LLMConfig 列表
 * POST /api/admin/llm —— 新建 LLMConfig (默认 inactive)
 *
 * api_key:POST 时必填,加密存储;响应永远不含明文。
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { encryptApiKey } from "@/lib/platform/llm";
import { getConfig } from "@/lib/platform/config";

// provider: 自由文本 (含主流厂商 + 自定义) — 调用层根据 api_protocol 路由
// api_protocol: openai 兼容 (默认) | anthropic Messages API
const PROTOCOLS = ["openai", "anthropic"] as const;
const createSchema = z.object({
  name: z.string().min(1).max(50),
  provider: z.string().min(1).max(40),
  api_protocol: z.enum(PROTOCOLS).optional(),
  base_url: z.string().url().optional(),
  api_key: z.string().min(8, "api_key 至少 8 位"),
  model: z.string().min(1).max(80),
  temperature: z.number().min(0).max(2).optional(),
  timeout_ms: z.number().int().min(1000).max(120_000).optional(),
  retries: z.number().int().min(0).max(5).optional(),
  supports_vision: z.boolean().optional(),
});

function maskKey(key: string): string {
  if (!key) return "(空)";
  if (key.length <= 8) return "(隐藏)";
  return `${key.slice(0, 4)}····················${key.slice(-4)}`;
}

export async function GET() {
  const a = await requirePermission("module:llm");
  if (!a.ok) return a.response;
  // take: 100 防御 — 当前业务最多 ~10 条配置,加上限避免极端情况下意外加载太多
  const list = await db.lLMConfig.findMany({ orderBy: { updated_at: "desc" }, take: 100 });
  // 永不返回明文 api_key,只返回 maskedKey
  const cfg = (() => {
    try { return getConfig(); } catch { return null; }
  })();
  const encryptionKey = cfg?.llmEncryption.key;
  const items = list.map((c) => {
    let masked = "(无加密 key 无法解析)";
    if (encryptionKey) {
      try {
        const { decryptApiKey } = require("@/lib/platform/llm");
        const plain = decryptApiKey(c.api_key_encrypted, encryptionKey);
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
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:llm_edit");
  if (!a.ok) return a.response;

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "校验失败" },
      { status: 400 },
    );
  }
  const { name, provider, api_protocol = "openai", base_url, api_key, model, temperature = 0, timeout_ms = 30_000, retries = 2, supports_vision = false } = parsed.data;

  // name 唯一
  const nameDup = await db.lLMConfig.findUnique({ where: { name } });
  if (nameDup) {
    return NextResponse.json({ error: "NAME_TAKEN", message: `配置名称 "${name}" 已存在` }, { status: 409 });
  }
  // (provider, model) 唯一
  const modelDup = await db.lLMConfig.findFirst({ where: { provider, model } });
  if (modelDup) {
    return NextResponse.json(
      { error: "MODEL_TAKEN", message: `${provider} 下已有模型 "${model}" (配置: ${modelDup.name})` },
      { status: 409 },
    );
  }

  let cfg: ReturnType<typeof getConfig>;
  try { cfg = getConfig(); } catch (e) {
    console.error("[/api/admin/llm] getConfig failed:", e);
    return NextResponse.json(
      { error: "NO_ENCRYPTION_KEY", message: "加密密钥未配置，请联系管理员" },
      { status: 500 },
    );
  }
  const api_key_encrypted = encryptApiKey(api_key, cfg.llmEncryption.key);

  const created = await db.lLMConfig.create({
    data: {
      name, provider, api_protocol, base_url: base_url ?? null, api_key_encrypted,
      model, temperature, timeout_ms, retries, supports_vision,
      is_active: false,
      updated_by: a.session.user.email ?? a.session.user.name ?? "admin",
    },
    select: { id: true, name: true },
  });
  return NextResponse.json({ id: created.id, name: created.name }, { status: 201 });
}
