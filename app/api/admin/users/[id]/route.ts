/**
 * GET /api/admin/users/[id] — 单个用户详情
 * PATCH /api/admin/users/[id] — 更新角色 / 配额 / 启用 / 姓名
 * DELETE /api/admin/users/[id] — 软删除 (is_active=false)
 *
 * 鉴权:requireAdmin。
 *
 * PATCH body (任选 patch):
 *   { role?, daily_quota?, is_active?, name? }
 *
 * DELETE 默认软删 (is_active=false),不影响 FK 关联数据。
 * 不支持 hard delete (有 FK 约束 + 数据保留策略,需要专门的 admin tooling)。
 *
 * 安全约束:
 *   - admin 不能改自己的 role(防止自我降权锁死系统)
 *   - admin 不能停用自己 (DELETE / PATCH is_active=false self → 400)
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/platform/permissions";
import { setForceLogoutNow } from "@/lib/platform/forceLogout";
import { db } from "@/lib/platform/db";

// 当前活跃 4 角色 (legacy 已合并 pm)
const ROLES = ["presales", "pm", "director", "admin"] as const;
const patchSchema = z.object({
  role: z.enum(ROLES).optional(),
  daily_quota: z.number().int().min(0).nullable().optional(), // null = 无上限
  is_active: z.boolean().optional(),
  name: z.string().min(1).max(50).optional(),
});

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:users");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  const u = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      phone: true,
      name: true,
      role: true,
      is_active: true,
      daily_quota: true,
      last_login_at: true,
      created_at: true,
    },
  });
  if (!u) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ user: u });
}

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:users");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }
  const data = parsed.data;
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "INVALID_INPUT", message: "no fields to update" }, { status: 400 });
  }

  // 安全:不能给自己改 role 或 is_active
  if (id === a.session.user.id) {
    if (data.role !== undefined && data.role !== a.session.user.role) {
      return NextResponse.json(
        { error: "SELF_GUARD", message: "不能修改自己的角色" },
        { status: 400 },
      );
    }
    if (data.is_active === false) {
      return NextResponse.json(
        { error: "SELF_GUARD", message: "不能停用自己" },
        { status: 400 },
      );
    }
  }

  try {
    const u = await db.user.update({
      where: { id },
      data,
      select: {
        id: true, email: true, name: true, role: true, is_active: true, daily_quota: true,
      },
    });
    if (data.is_active === false) {
      await setForceLogoutNow(id);
    }
    return NextResponse.json({ user: u });
  } catch (e) {
    const err = e as { code?: string };
    if (err?.code === "P2025") {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    console.error('[admin/users/[id] PATCH] unexpected error:', e);
    return NextResponse.json({ error: "DB_ERROR", message: "更新失败" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:user_delete");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  if (id === a.session.user.id) {
    return NextResponse.json(
      { error: "SELF_GUARD", message: "不能删除自己" },
      { status: 400 },
    );
  }

  try {
    await db.user.update({ where: { id }, data: { is_active: false } });
    await setForceLogoutNow(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as { code?: string };
    if (err?.code === "P2025") {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    console.error('[admin/users/[id] DELETE] unexpected error:', e);
    return NextResponse.json({ error: "DB_ERROR", message: "删除失败" }, { status: 500 });
  }
}
