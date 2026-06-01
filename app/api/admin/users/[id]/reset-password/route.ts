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
import * as model from "./resetPasswordRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:user_reset_password");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const selfGuard = model.getResetPasswordSelfGuard(id, a.session.user.id);
  if (selfGuard) {
    return NextResponse.json(selfGuard.body, { status: selfGuard.status });
  }

  const target = await db.user.findUnique(model.buildResetPasswordTargetQuery(id));
  if (!target) return NextResponse.json(model.buildResetPasswordNotFoundBody(), { status: 404 });

  const initialPassword = getDefaultInitialPassword();
  const password_hash = await bcrypt.hash(initialPassword, BCRYPT_ROUNDS);
  await db.user.update({
    where: { id },
    data: model.buildResetPasswordUpdateData(password_hash),
  });
  await setForceLogoutNow(id);

  return NextResponse.json(model.buildResetPasswordSuccessBody(initialPassword));
}
