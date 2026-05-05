/**
 * POST /api/admin/onboarding/complete
 *
 * 更新当前用户 User.onboarded_at = now()
 * 权限: module:onboarding (通过 requirePermission 校验)
 */

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

export async function POST(): Promise<Response> {
  const a = await requirePermission("module:onboarding");
  if (!a.ok) return a.response;

  const userId = a.session.user.id as string;
  if (!userId) {
    return NextResponse.json({ error: "用户 ID 不存在" }, { status: 400 });
  }

  await db.user.update({
    where: { id: userId },
    data: { onboarded_at: new Date() },
  });

  return NextResponse.json({ ok: true });
}
