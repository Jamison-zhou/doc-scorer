/**
 * GET    /api/admin/snapshots/[id] — 详情(看完整 llm_config + detector_versions)
 * DELETE /api/admin/snapshots/[id] — 删除(硬删,无回滚)
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:snapshots");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  const s = await db.snapshot.findUnique({ where: { id } });
  if (!s) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({
    id: s.id, name: s.name, note: s.note, is_auto: s.is_auto,
    created_by: s.created_by, created_at: s.created_at.toISOString(),
    llm_config: s.llm_config, detector_versions: s.detector_versions,
  });
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:snapshots");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  try {
    await db.snapshot.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
}
