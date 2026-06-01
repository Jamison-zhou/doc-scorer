import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import * as standardModuleModel from "./standardModuleDetailRouteModel";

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
  if (!m) return NextResponse.json(standardModuleModel.buildStandardModuleNotFoundBody(), { status: 404 });

  return NextResponse.json(standardModuleModel.buildStandardModuleDetailResponseBody(m));
}

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(standardModuleModel.buildStandardModuleInvalidInputBody("body must be JSON"), { status: 400 });
  }
  const parsed = standardModuleModel.parseStandardModulePatchBody(body);
  if (!parsed.ok) {
    return NextResponse.json(parsed.body, { status: 400 });
  }

  try {
    const updated = await db.standardModule.update({
      where: { id },
      data: standardModuleModel.buildStandardModuleUpdateData(parsed.isActive!),
      select: { id: true, is_active: true },
    });
    return NextResponse.json(standardModuleModel.buildStandardModuleUpdateBody(updated));
  } catch {
    return NextResponse.json(standardModuleModel.buildStandardModuleNotFoundBody(), { status: 404 });
  }
}
