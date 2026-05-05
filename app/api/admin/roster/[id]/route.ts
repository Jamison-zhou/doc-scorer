/**
 * PATCH /api/admin/roster/[id] — 改 is_active / 部门 / 姓名
 * DELETE /api/admin/roster/[id] — 硬删 (未注册才允许;已绑 user 改成 is_active=false)
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

type RouteCtx = { params: Promise<{ id: string }> };

const patchSchema = z
  .object({
    department: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(40).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: "no fields to update" });

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:roster");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", message: parsed.error.issues[0]?.message }, { status: 400 });
  }
  try {
    await db.employeeRoster.update({ where: { id }, data: parsed.data });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:roster");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  const r = await db.employeeRoster.findUnique({ where: { id }, select: { user_id: true } });
  if (!r) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (r.user_id) {
    // 已注册 → 软删
    await db.employeeRoster.update({ where: { id }, data: { is_active: false } });
    return NextResponse.json({ ok: true, soft: true });
  }
  await db.employeeRoster.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
