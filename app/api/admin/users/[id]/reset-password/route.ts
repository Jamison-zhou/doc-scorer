/**
 * POST /api/admin/users/[id]/reset-password
 *
 * 管理员代用户重置密码 → 默认密码 + 强制改密 + force_logout_at
 */

import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { requirePermission } from "@/lib/platform/permissions";
import { BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { getDefaultInitialPassword } from "@/lib/platform/defaultInitialPassword";
import { setForceLogoutNow } from "@/lib/platform/forceLogout";
import { db } from "@/lib/platform/db";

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

  const initialPassword = getDefaultInitialPassword();
  const password_hash = await bcrypt.hash(initialPassword, BCRYPT_ROUNDS);
  await db.user.update({
    where: { id },
    data: { password_hash, password_must_change: true },
  });
  await setForceLogoutNow(id);

  return NextResponse.json({ ok: true, initial_password: initialPassword });
}
