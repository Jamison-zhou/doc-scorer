/**
 * POST /api/admin/users/[id]/reset-password
 *
 * 管理员代用户重置密码。
 * 流程:
 *   1. requireAdmin
 *   2. 将密码重置为默认密码 Csai@123
 *   3. 设置 password_must_change = true，用户下次登录时强制修改
 *
 * 安全: 不允许重置自己 (admin 改自己密码走 /me 自服务路径)。
 */

import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { requirePermission } from "@/lib/platform/permissions";
import { BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

const DEFAULT_PASSWORD = "Csai@123";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:user_reset_password");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  if (id === a.session.user.id) {
    return NextResponse.json(
      { error: "SELF_GUARD", message: "不能重置自己的密码,请走自服务改密入口" },
      { status: 400 },
    );
  }

  const target = await db.user.findUnique({ where: { id }, select: { id: true } });
  if (!target) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const password_hash = await bcrypt.hash(DEFAULT_PASSWORD, BCRYPT_ROUNDS);
  await db.user.update({
    where: { id },
    data: { password_hash, password_must_change: true },
  });

  return NextResponse.json({ ok: true });
}
