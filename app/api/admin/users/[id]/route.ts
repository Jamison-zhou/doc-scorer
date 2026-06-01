import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { setForceLogoutNow } from "@/lib/platform/forceLogout";
import { db } from "@/lib/platform/db";
import {
  buildDeleteUserData,
  buildDeleteUserResponse,
  buildUserDetailResponse,
  getUserPatchBlocker,
  isPrismaRecordNotFoundError,
  patchUserSchema,
  shouldForceLogoutAfterUserPatch,
} from "./userDetailRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:users");
  if (!a.ok) return a.response;

  const { id } = await ctx.params;
  const u = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      phone: true,
      name: true,
      role: true,
      is_active: true,
      daily_quota: true,
      last_login_at: true,
      created_at: true,
    },
  });
  if (!u) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  return NextResponse.json(buildUserDetailResponse(u));
}

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:users");
  if (!a.ok) return a.response;

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }

  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const blocker = getUserPatchBlocker({ targetUserId: id, sessionUser: a.session.user, data });
  if (blocker) return NextResponse.json(blocker.body, { status: blocker.status });

  try {
    const u = await db.user.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        is_active: true,
        daily_quota: true,
      },
    });
    if (shouldForceLogoutAfterUserPatch(data)) {
      await setForceLogoutNow(id);
    }
    return NextResponse.json(buildUserDetailResponse(u));
  } catch (error) {
    if (isPrismaRecordNotFoundError(error)) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    console.error("[admin/users/[id] PATCH] unexpected error:", error);
    return NextResponse.json({ error: "DB_ERROR", message: "更新失败" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:user_delete");
  if (!a.ok) return a.response;

  const { id } = await ctx.params;
  if (id === a.session.user.id) {
    return NextResponse.json({ error: "SELF_GUARD", message: "不能删除自己" }, { status: 400 });
  }

  try {
    await db.user.update({ where: { id }, data: buildDeleteUserData() });
    await setForceLogoutNow(id);
    return NextResponse.json(buildDeleteUserResponse());
  } catch (error) {
    if (isPrismaRecordNotFoundError(error)) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    console.error("[admin/users/[id] DELETE] unexpected error:", error);
    return NextResponse.json({ error: "DB_ERROR", message: "删除失败" }, { status: 500 });
  }
}
