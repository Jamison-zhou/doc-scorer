import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import {
  buildDetectRunResponseBody,
  getDetectDeleteBlocker,
  getDetectRunAccessBlocker,
  NO_STORE_HEADERS,
} from "./detectDetailRouteModel";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: Request, ctx: RouteContext): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "未登录" },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await ctx.params;
  const run = await db.detectionRun.findUnique({
    where: { id },
    include: { file: true },
  });

  if (!run) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "记录不存在" },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const blocker = getDetectRunAccessBlocker({
    run,
    userId: session.user.id,
    role: session.user.role,
  });
  if (blocker) {
    return NextResponse.json(blocker.body, {
      status: blocker.status,
      headers: NO_STORE_HEADERS,
    });
  }

  return NextResponse.json(buildDetectRunResponseBody(run), {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}

export async function DELETE(_req: Request, ctx: RouteContext): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHORIZED", message: "未登录" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const run = await db.detectionRun.findUnique({
    where: { id },
    select: { user_id: true, file_id: true },
  });

  if (!run) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const blocker = getDetectDeleteBlocker({ run, userId: session.user.id });
  if (blocker) {
    return NextResponse.json(blocker.body, { status: blocker.status });
  }

  await db.uploadedFile.update({
    where: { id: run.file_id },
    data: { deleted_at: new Date() },
  });

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
