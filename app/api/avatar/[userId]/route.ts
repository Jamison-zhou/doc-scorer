/**
 * GET /api/avatar/[userId]
 *
 * 头像读取路由 — 给 <img> 标签直接当 src 用。
 *
 * 权限: 已登录 (头像本身不算敏感, 但加 auth 防外部直接刷接口看用户列表)。
 * 响应: 头像图片二进制流, Content-Type 按扩展名。
 *
 * 找不到头像 → 302 跳到 /avatars/default.png (兜底), 或 404 (这里选 404 由前端 <img> onError fallback 到姓名色块)。
 */

import { NextResponse, type NextRequest } from "next/server";
import * as fs from "fs/promises";
import { auth } from "@/lib/platform/auth";
import { findAvatarFile } from "@/lib/platform/avatarStorage";
import * as model from "./avatarReadRouteModel";

type RouteCtx = { params: Promise<{ userId: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(model.buildAvatarReadUnauthorizedBody(), { status: 401 });
  }

  const { userId } = await ctx.params;
  const sessionUserId = (session.user as { id?: string }).id;
  const perms = (session.user as { permissions?: string[] }).permissions ?? [];
  const accessBlocker = model.getAvatarReadAccessBlocker({
    targetUserId: userId,
    sessionUserId,
    role: session.user.role,
    permissions: perms,
  });
  if (accessBlocker) {
    return NextResponse.json(accessBlocker.body, { status: accessBlocker.status });
  }

  const found = await findAvatarFile(userId);
  if (!found) {
    return NextResponse.json(model.buildAvatarReadNotFoundBody(), { status: 404 });
  }

  let buf: Buffer;
  try {
    buf = await fs.readFile(found.absPath);
  } catch {
    return NextResponse.json(model.buildAvatarReadFailedBody(), { status: 500 });
  }

  return new NextResponse(buf as unknown as BodyInit, {
    headers: model.buildAvatarReadHeaders(found.ext),
  });
}
