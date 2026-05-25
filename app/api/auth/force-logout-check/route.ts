/**
 * GET /api/auth/force-logout-check
 *
 * middleware 用: 校验当前 JWT.iat 是否早于 user.force_logout_at.
 * 走 /api/auth/* 公开前缀, 但无 session 时返回 401.
 */

import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { isSessionForceLoggedOut } from "@/lib/platform/forceLogout";

export async function GET(req: Request): Promise<Response> {
  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!secret) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const token = await getToken({
    req,
    secret,
    secureCookie: process.env.NODE_ENV === "production",
  });
  const userId = token?.uid as string | undefined;
  const iat = token?.iat;
  if (!userId || typeof iat !== "number") {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const forced = await isSessionForceLoggedOut(userId, iat);
  if (forced) {
    return NextResponse.json({ ok: false, forced: true }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
