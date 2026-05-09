/**
 * GET /api/admin/conversions/[id]
 *
 * 拉单条转换详情 — 给详情页 SSR 用 (BreakdownView 直接消费 output)。
 *
 * 权限: module:conversions (admin / pm)
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:conversions");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const conv = await db.requirementConversion.findUnique({
    where: { id },
    select: {
      id: true,
      run_id: true,
      status: true,
      output: true,
      error_message: true,
      created_at: true,
      completed_at: true,
      user: { select: { id: true, name: true, email: true } },
      run: {
        select: {
          id: true,
          project_name: true,
          total_issues: true,
          file: { select: { filename: true } },
        },
      },
    },
  });
  if (!conv) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "转换记录不存在" },
      { status: 404 },
    );
  }
  return NextResponse.json({
    id: conv.id,
    run_id: conv.run_id,
    status: conv.status,
    output: conv.output,
    error_message: conv.error_message,
    created_at: conv.created_at.toISOString(),
    completed_at: conv.completed_at?.toISOString() ?? null,
    user: conv.user,
    project_name: conv.run?.project_name ?? null,
    filename: conv.run?.file?.filename ?? null,
    total_issues: conv.run?.total_issues ?? null,
  });
}
