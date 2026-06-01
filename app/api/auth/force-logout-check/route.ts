/**
 * GET /api/auth/force-logout-check
 *
 * middleware 用: 校验当前 JWT.iat 是否早于 user.force_logout_at.
 * 走 /api/auth/* 公开前缀, 但无 session 时返回 401.
 */

import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { isSessionForceLoggedOut } from "@/lib/platform/forceLogout";
import * as model from "./forceLogoutCheckRouteModel";

export async function GET(req: Request): Promise<Response> {
  const secret = model.getForceLogoutCheckSecret({
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
    AUTH_SECRET: process.env.AUTH_SECRET,
  });
  if (!secret) {
    return NextResponse.json(model.buildForceLogoutCheckMissingSecretBody(), { status: 500 });
  }

  const token = await getToken(model.buildForceLogoutCheckTokenOptions(req, secret, process.env.NODE_ENV));
  const identity = model.getForceLogoutCheckIdentity(token);
  if (!identity.ok) {
    return NextResponse.json(identity.body, { status: identity.status });
  }

  const forced = await isSessionForceLoggedOut(identity.userId, identity.iat);
  if (forced) {
    return NextResponse.json(model.buildForceLogoutCheckForcedBody(), { status: 401 });
  }
  return NextResponse.json(model.buildForceLogoutCheckSuccessBody());
}
