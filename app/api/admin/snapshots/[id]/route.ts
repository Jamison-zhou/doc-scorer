/**
 * GET    /api/admin/snapshots/[id] — 详情(看完整 llm_config + detector_versions)
 * DELETE /api/admin/snapshots/[id] — 删除(硬删,无回滚)
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import * as model from "./snapshotDetailRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:snapshots");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  const s = await db.snapshot.findUnique(model.buildSnapshotDetailQuery(id));
  if (!s) return NextResponse.json(model.buildSnapshotDetailNotFoundBody(), { status: 404 });
  return NextResponse.json(model.buildSnapshotDetailBody(s));
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:snapshots");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  try {
    await db.snapshot.delete(model.buildSnapshotDeleteArgs(id));
    return NextResponse.json(model.buildSnapshotDeletedBody());
  } catch {
    return NextResponse.json(model.buildSnapshotDetailNotFoundBody(), { status: 404 });
  }
}
