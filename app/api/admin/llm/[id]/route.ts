/**
 * PATCH  /api/admin/llm/[id] —— 编辑 LLMConfig
 * DELETE /api/admin/llm/[id] —— 删除 (active=true 不允许)
 *
 * api_key 字段:
 *   - 不传 → 保留原值
 *   - 传 "" → 拒绝
 *   - 传新值 → 加密替换
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { encryptApiKey } from "@/lib/platform/llm";
import { getConfig } from "@/lib/platform/config";

const PROTOCOLS = ["openai", "anthropic"] as const;
const patchSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  provider: z.string().min(1).max(40).optional(),
  api_protocol: z.enum(PROTOCOLS).optional(),
  base_url: z.string().url().nullable().optional(),
  api_key: z.string().min(8, "api_key 至少 8 位").optional(),
  model: z.string().min(1).max(80).optional(),
  temperature: z.number().min(0).max(2).optional(),
  timeout_ms: z.number().int().min(1000).max(120_000).optional(),
  retries: z.number().int().min(0).max(5).optional(),
  supports_vision: z.boolean().optional(),
});

type RouteCtx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:llm_edit");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "校验失败" },
      { status: 400 },
    );
  }
  const { api_key, provider, model, name, ...rest } = parsed.data;
  const data: Record<string, unknown> = { ...rest, updated_by: a.session.user.email ?? "admin" };
  if (provider !== undefined) data.provider = provider;
  if (model !== undefined) data.model = model;
  if (name !== undefined) data.name = name;

  // name 唯一性预检 (排除自身)
  if (name !== undefined) {
    const dup = await db.lLMConfig.findFirst({
      where: { name, NOT: { id } },
      select: { id: true },
    });
    if (dup) {
      return NextResponse.json(
        { error: "NAME_TAKEN", message: `配置名称 "${name}" 已存在` },
        { status: 409 },
      );
    }
  }

  if (api_key !== undefined) {
    let cfg: ReturnType<typeof getConfig>;
    try { cfg = getConfig(); } catch (e) {
      console.error("[/api/admin/llm/[id]] getConfig failed:", e);
      return NextResponse.json(
        { error: "NO_ENCRYPTION_KEY", message: "加密密钥未配置，请联系管理员" },
        { status: 500 },
      );
    }
    data.api_key_encrypted = encryptApiKey(api_key, cfg.llmEncryption.key);
  }

  // (provider, model) 唯一性预检 (改 provider 或 model 时)
  if (provider !== undefined || model !== undefined) {
    const current = await db.lLMConfig.findUnique({ where: { id }, select: { provider: true, model: true } });
    if (!current) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    const nextProvider = provider ?? current.provider;
    const nextModel = model ?? current.model;
    const dup = await db.lLMConfig.findFirst({
      where: { provider: nextProvider, model: nextModel, NOT: { id } },
    });
    if (dup) {
      return NextResponse.json(
        { error: "MODEL_TAKEN", message: `${nextProvider} 下已有模型 "${nextModel}" (配置: ${dup.name})` },
        { status: 409 },
      );
    }
  }

  try {
    const u = await db.lLMConfig.update({ where: { id }, data, select: { id: true } });
    return NextResponse.json({ ok: true, id: u.id });
  } catch (e) {
    // Prisma P2002 = unique constraint violation
    // 在 TOCTOU 场景下 (并发 PATCH 把多条改成同一对 (provider, model)),
    // 上面的预检会漏掉,DB unique 约束兜底,这里翻译成 409 友好错误
    const err = e as { code?: string; meta?: { target?: string[] } };
    if (err?.code === "P2002") {
      const target = err.meta?.target ?? [];
      if (target.includes("name")) {
        return NextResponse.json({ error: "NAME_TAKEN", message: "配置名称已存在" }, { status: 409 });
      }
      if (target.includes("provider") && target.includes("model")) {
        return NextResponse.json(
          { error: "MODEL_TAKEN", message: "该服务商下已有同名模型" },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: "CONFLICT", message: "唯一性约束冲突" }, { status: 409 });
    }
    // P2025 = record not found
    if (err?.code === "P2025") {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    // 其他错误抛出更明确的状态码,而不是误报 NOT_FOUND
    console.error("[/api/admin/llm/[id]] update failed:", e);
    return NextResponse.json(
      { error: "DB_ERROR", message: "保存配置失败，请稍后重试" },
      { status: 500 },
    );
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:llm_edit");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const c = await db.lLMConfig.findUnique({ where: { id }, select: { is_active: true } });
  if (!c) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (c.is_active) {
    return NextResponse.json({ error: "ACTIVE_CANNOT_DELETE", message: "active 配置不能删,先激活别的或新建" }, { status: 400 });
  }
  await db.lLMConfig.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
