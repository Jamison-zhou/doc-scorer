import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildConversionDetailBody,
  buildConversionDetailNotFoundBody,
  buildConversionDetailQuery,
} from "./conversionDetailRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:conversions");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const conv = await db.requirementConversion.findUnique(buildConversionDetailQuery(id));
  if (!conv) {
    return NextResponse.json(buildConversionDetailNotFoundBody(), { status: 404 });
  }
  return NextResponse.json(buildConversionDetailBody(conv));
}
