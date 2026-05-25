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
import { findAvatarFile, AVATAR_EXT_TO_MIME } from "@/lib/platform/avatarStorage";

type RouteCtx = { params: Promise<{ userId: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { userId } = await ctx.params;
  const sessionUserId = (session.user as { id?: string }).id;
  const perms = (session.user as { permissions?: string[] }).permissions ?? [];
  const canReadOthers =
    session.user.role === "admin" ||
    perms.includes("module:users") ||
    perms.includes("module:cases");
  if (userId !== sessionUserId && !canReadOthers) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const found = await findAvatarFile(userId);
  if (!found) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  let buf: Buffer;
  try {
    buf = await fs.readFile(found.absPath);
  } catch {
    return NextResponse.json({ error: "READ_FAILED" }, { status: 500 });
  }

  return new NextResponse(buf as unknown as BodyInit, {
    headers: {
      "Content-Type": AVATAR_EXT_TO_MIME[found.ext],
      // 短缓存 — 用户刚改头像, 1 分钟内别让浏览器拿旧图; user.avatar_url 带 ?v= 是主要的 cache bust
      "Cache-Control": "private, max-age=60",
    },
  });
}
