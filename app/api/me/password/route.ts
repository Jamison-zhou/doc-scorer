/**
 * POST /api/me/password —— 业务端用户改自己的密码
 *
 * Body:
 *   { oldPassword: string, newPassword: string }
 *
 * 流程:
 *   1. requireUser
 *   2. zod 校验 (新密码 >= 6)
 *   3. bcrypt.compare 旧密码 (拿 password_hash);错 → 401 BAD_OLD
 *   4. 新密码不能跟旧相同 → 400 SAME
 *   5. bcrypt.hash 新密码 + db.user.update
 *   6. 返回 { ok: true }
 *
 * 不动 NextAuth session — 用户继续保持登录态 (jwt 已 issued)。
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { requireUser, BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

const schema = z.object({
  oldPassword: z.string().min(1, "请输入旧密码"),
  newPassword: z
    .string()
    .min(8, "密码至少 8 位且含字母+数字")
    .max(128, "新密码过长")
    .regex(/(?=.*[A-Za-z])(?=.*\d)/, "密码至少 8 位且含字母+数字"),
});

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requireUser();
  if (!a.ok) return a.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "校验失败" },
      { status: 400 },
    );
  }
  const { oldPassword, newPassword } = parsed.data;

  if (oldPassword === newPassword) {
    return NextResponse.json({ error: "SAME", message: "新密码不能跟旧密码相同" }, { status: 400 });
  }

  const userId = a.session.user.id;
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { password_hash: true },
  });
  if (!user) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const ok = await bcrypt.compare(oldPassword, user.password_hash);
  if (!ok) {
    return NextResponse.json({ error: "BAD_OLD", message: "旧密码不正确" }, { status: 401 });
  }

  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  // 同时清掉强制改密 flag (首次登录场景)
  await db.user.update({
    where: { id: userId },
    data: { password_hash: newHash, password_must_change: false },
  });

  return NextResponse.json({ ok: true });
}
