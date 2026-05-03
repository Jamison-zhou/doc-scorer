/**
 * POST /api/admin/users/[id]/reset-password
 *
 * 管理员代用户重置密码 (废弃邮件链路改走此入口,见 P4-W2 commit 91dd3ec)。
 * 流程:
 *   1. requireAdmin
 *   2. 生成 8 位随机临时密码
 *   3. bcrypt hash → 写 password_hash
 *   4. 一次性返回明文给 admin (admin 口头/钉钉告知用户)
 *
 * TODO (Phase E 收尾或 M0 后续):
 *   - 加 password_must_change=true 字段,首次登录强制改密
 *   - 现状靠 admin 口头告知用户"这是临时密码,请尽快改"
 *
 * 安全:不允许重置自己 (admin 改自己密码走 /me 自服务路径,本接口不含)。
 */

import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requireAdmin();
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

  const newPassword = generateTempPassword();
  const password_hash = await bcrypt.hash(newPassword, 10);
  await db.user.update({ where: { id }, data: { password_hash } });

  return NextResponse.json({ ok: true, temp_password: newPassword });
}

function generateTempPassword(): string {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
