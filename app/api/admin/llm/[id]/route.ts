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
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { encryptApiKey } from "@/lib/platform/llm";
import { getConfig } from "@/lib/platform/config";

const PROVIDERS = ["xiaomi", "moonshot"] as const;
const patchSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  provider: z.enum(PROVIDERS).optional(),
  base_url: z.string().url().nullable().optional(),
  api_key: z.string().min(8, "api_key 至少 8 位").optional(),
  model: z.string().min(1).optional(),
  temperature: z.number().min(0).max(2).optional(),
  timeout_ms: z.number().int().min(1000).max(120_000).optional(),
  retries: z.number().int().min(0).max(5).optional(),
});

type RouteCtx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requireAdmin();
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
  const { api_key, ...rest } = parsed.data;
  const data: Record<string, unknown> = { ...rest, updated_by: a.session.user.email ?? "admin" };

  if (api_key !== undefined) {
    let cfg: ReturnType<typeof getConfig>;
    try { cfg = getConfig(); } catch (e) {
      return NextResponse.json({ error: "NO_ENCRYPTION_KEY", message: e instanceof Error ? e.message : "" }, { status: 500 });
    }
    data.api_key_encrypted = encryptApiKey(api_key, cfg.llmEncryption.key);
  }

  try {
    const u = await db.lLMConfig.update({ where: { id }, data, select: { id: true } });
    return NextResponse.json({ ok: true, id: u.id });
  } catch {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requireAdmin();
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
