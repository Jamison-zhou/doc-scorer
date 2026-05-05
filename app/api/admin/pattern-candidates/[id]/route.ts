/**
 * GET    /api/admin/pattern-candidates/[id] —— 详情(含完整 content + source_files)
 * PATCH  /api/admin/pattern-candidates/[id] —— 改 status (主要用于 reject)
 * DELETE /api/admin/pattern-candidates/[id] —— 硬删 (谨慎用,一般 PM 用 PATCH→rejected 即可)
 *
 * 鉴权:requireAdmin
 *
 * PATCH body: { status: "rejected" | "pending" }
 *   - 不允许直接 PATCH 到 "promoted" — 必须走 /promote 端点(要事务建 StandardModule)
 *   - reject 时设 reviewer_id + reviewed_at
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const c = await db.patternCandidate.findUnique({
    where: { id },
    include: {
      reviewer: { select: { id: true, name: true, email: true } },
      module: { select: { id: true, name: true, version: true, is_active: true } },
    },
  });
  if (!c) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  return NextResponse.json({
    candidate: {
      ...c,
      created_at: c.created_at.toISOString(),
      updated_at: c.updated_at.toISOString(),
      reviewed_at: c.reviewed_at ? c.reviewed_at.toISOString() : null,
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
  const status = (body as { status?: string } | null)?.status;
  if (status !== "rejected" && status !== "pending") {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: "status must be 'rejected' or 'pending'; use /promote to promote" },
      { status: 400 },
    );
  }

  try {
    const updated = await db.patternCandidate.update({
      where: { id },
      data: {
        status,
        reviewer_id: a.session.user.id,
        reviewed_at: new Date(),
      },
      select: { id: true, status: true, reviewed_at: true },
    });
    return NextResponse.json({
      ok: true,
      candidate: {
        ...updated,
        reviewed_at: updated.reviewed_at ? updated.reviewed_at.toISOString() : null,
      },
    });
  } catch {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  try {
    await db.patternCandidate.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
}
