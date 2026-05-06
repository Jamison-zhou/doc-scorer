/**
 * GET    /api/admin/cases/[id] — case 详情(含 run 报告 + solution 全文)
 * PATCH  /api/admin/cases/[id] — 更新 metadata + outcome (复盘)
 * DELETE /api/admin/cases/[id] — 硬删 (Phase A 决策 P-4 求简)
 *
 * 鉴权:requireAdmin。
 *
 * GET 返回:
 *   {
 *     case: {  ...metadata },
 *     requirement_run: { id, status, file?, detection_report? } | null,
 *     solution: { id, title, body?, file? } | null
 *   }
 *
 * PATCH 同时:
 *   - 任意 field 改动会更新 reviewer_id 为当前 admin (即"复盘者")
 *   - outcome 必须 ∈ enum
 *
 * DELETE 硬删:
 *   - 只删 ProjectCase 行,不删关联 Solution / DetectionRun (它们独立资源)
 *   - 决策 P-4: Phase A 简化,无软删/无回收站
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { caseUpdateSchema } from "@/lib/domain/cases/schemas";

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

  return NextResponse.json({ case: c });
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

  // 先拿当前 standard_module_id（用于判断是否变更）
  const current = await db.projectCase.findUnique({
    where: { id },
    select: { standard_module_id: true },
  });
  if (!current) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const oldModuleId = current.standard_module_id;
  // parsed.data.standard_module_id 存在（包括 null）才算"有变更意图"
  const newModuleId =
    "standard_module_id" in parsed.data ? parsed.data.standard_module_id : undefined;
  const moduleChanged =
    newModuleId !== undefined && newModuleId !== oldModuleId;

  try {
    const updated = await db.$transaction(async (tx) => {
      const c = await tx.projectCase.update({
        where: { id },
        data: {
          ...parsed.data,
          reviewer_id: a.session.user.id, // 任何编辑都视为"由当前 admin 复盘/维护"
        },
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

      if (moduleChanged) {
        if (oldModuleId) {
          await tx.standardModule.update({
            where: { id: oldModuleId },
            data: { usage_count: { decrement: 1 } },
          });
        }
        if (newModuleId) {
          await tx.standardModule.update({
            where: { id: newModuleId },
            data: { usage_count: { increment: 1 }, last_used_at: new Date() },
          });
        }
      }

      return c;
    });
    return NextResponse.json({ case: updated });
  } catch (error) {
    // P2025 = record not found
    const err = error as { code?: string };
    if (err?.code === "P2025") {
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
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as { code?: string };
    if (err?.code === "P2025") {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    console.error('[admin/cases/[id] DELETE] unexpected error:', e);
    return NextResponse.json({ error: "DB_ERROR", message: "删除失败" }, { status: 500 });
  }
}
