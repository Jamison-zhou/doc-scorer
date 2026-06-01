import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildRosterDetailInvalidJsonBody,
  buildRosterDetailNotFoundBody,
  buildRosterDetailSoftDeleteData,
  buildRosterDetailSoftDeleteSuccessBody,
  buildRosterDetailSuccessBody,
  getRosterDeleteMode,
  parseRosterPatchBody,
} from "./rosterDetailRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:roster");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json(buildRosterDetailInvalidJsonBody(), { status: 400 });
  }
  const parsed = parseRosterPatchBody(body);
  if (!parsed.ok) {
    return NextResponse.json(parsed.body, { status: parsed.status });
  }
  try {
    await db.employeeRoster.update({ where: { id }, data: parsed.data });
    return NextResponse.json(buildRosterDetailSuccessBody());
  } catch {
    return NextResponse.json(buildRosterDetailNotFoundBody(), { status: 404 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:roster");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  const r = await db.employeeRoster.findUnique({ where: { id }, select: { user_id: true } });
  if (!r) return NextResponse.json(buildRosterDetailNotFoundBody(), { status: 404 });
  if (getRosterDeleteMode(r) === "soft") {
    await db.employeeRoster.update({ where: { id }, data: buildRosterDetailSoftDeleteData() });
    return NextResponse.json(buildRosterDetailSoftDeleteSuccessBody());
  }
  await db.employeeRoster.delete({ where: { id } });
  return NextResponse.json(buildRosterDetailSuccessBody());
}
