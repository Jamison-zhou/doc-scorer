import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { caseUpdateSchema } from "@/lib/domain/cases/schemas";
import {
  buildCaseDetailResponse,
  buildCaseUpdateData,
  buildDeleteCaseResponse,
  buildStandardModuleUsageUpdates,
  getStandardModuleChange,
  isPrismaRecordNotFoundError,
} from "./caseDetailRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;

  const { id } = await ctx.params;
  const c = await db.projectCase.findUnique({
    where: { id },
    include: {
      requirement_run: {
        select: {
          id: true,
          status: true,
          completed_at: true,
          high_count: true,
          mid_count: true,
          low_count: true,
          total_issues: true,
          detection_report: true,
          file: { select: { id: true, filename: true, uploaded_at: true } },
          user: { select: { id: true, name: true, email: true } },
        },
      },
      solution: {
        select: {
          id: true,
          title: true,
          body: true,
          source: true,
          created_at: true,
          file: { select: { id: true, filename: true, uploaded_at: true } },
          user: { select: { id: true, name: true, email: true } },
        },
      },
      reviewer: { select: { id: true, name: true, email: true } },
      standard_module: { select: { id: true, name: true, version: true } },
    },
  });
  if (!c) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  return NextResponse.json(buildCaseDetailResponse(c));
}

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }

  const parsed = caseUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }

  const current = await db.projectCase.findUnique({
    where: { id },
    select: { standard_module_id: true },
  });
  if (!current) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const moduleChange = getStandardModuleChange(current.standard_module_id, parsed.data);

  try {
    const updated = await db.$transaction(async (tx) => {
      const c = await tx.projectCase.update({
        where: { id },
        data: buildCaseUpdateData(parsed.data, a.session.user.id),
        select: {
          id: true,
          title: true,
          client_name: true,
          industry_tag: true,
          outcome: true,
          outcome_note: true,
          updated_at: true,
          standard_module_id: true,
          reviewer: { select: { id: true, name: true, email: true } },
          standard_module: { select: { id: true, name: true, version: true } },
        },
      });

      for (const update of buildStandardModuleUsageUpdates(moduleChange)) {
        await tx.standardModule.update({
          where: { id: update.id },
          data: update.data,
        });
      }

      return c;
    });
    return NextResponse.json(buildCaseDetailResponse(updated));
  } catch (error) {
    if (isPrismaRecordNotFoundError(error)) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    console.error("[PATCH cases/[id]] transaction error:", error);
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;

  const { id } = await ctx.params;
  try {
    await db.projectCase.delete({ where: { id } });
    return NextResponse.json(buildDeleteCaseResponse());
  } catch (error) {
    if (isPrismaRecordNotFoundError(error)) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    console.error("[admin/cases/[id] DELETE] unexpected error:", error);
    return NextResponse.json({ error: "DB_ERROR", message: "删除失败" }, { status: 500 });
  }
}
