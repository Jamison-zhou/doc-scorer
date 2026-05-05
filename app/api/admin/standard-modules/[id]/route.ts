/**
 * GET   /api/admin/standard-modules/[id] —— 模块详情(含 markdown content + 来源 candidate)
 * PATCH /api/admin/standard-modules/[id] —— 改 is_active (下线/重新上架)
 *
 * 不实现 DELETE:模块发布后保留追溯,只能软下线 (is_active=false)。
 *
 * 鉴权:requireAdmin
 *
 * PATCH body: { is_active: boolean }
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const m = await db.standardModule.findUnique({
    where: { id },
    include: {
      candidate: {
        select: {
          id: true,
          topic: true,
          reuse_count: true,
          industries: true,
          source_files: true,
        },
      },
    },
  });
  if (!m) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  return NextResponse.json({
    module: {
      ...m,
      promoted_at: m.promoted_at.toISOString(),
    },
  });
}

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const v = (body as { is_active?: unknown } | null)?.is_active;
  if (typeof v !== "boolean") {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: "is_active must be boolean" },
      { status: 400 },
    );
  }

  try {
    const updated = await db.standardModule.update({
      where: { id },
      data: { is_active: v },
      select: { id: true, is_active: true },
    });
    return NextResponse.json({ ok: true, module: updated });
  } catch {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
}
