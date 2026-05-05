/**
 * POST /api/admin/cases/[id]/attach-solution — admin 给已存在 case 补方案文本
 *
 * 鉴权:requireAdmin。
 *
 * Body (attachSolutionAdminSchema):
 *   { text: string, title?: string }
 *
 * 行为(事务):
 *   1. 找 case,若已有 solution_id → 409 SOLUTION_ALREADY_ATTACHED
 *   2. 创建 Solution(source=manual, body=text, user_id=当前 admin)
 *   3. update case.solution_id
 *
 * 决策 P-5: Phase A 不支持上传 docx,只支持 textarea 贴文本。
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { attachSolutionAdminSchema } from "@/lib/domain/cases/schemas";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:cases");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const parsed = attachSolutionAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }
  const { text, title } = parsed.data;

  const c = await db.projectCase.findUnique({
    where: { id },
    select: { id: true, title: true, solution_id: true },
  });
  if (!c) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (c.solution_id) {
    return NextResponse.json(
      { error: "SOLUTION_ALREADY_ATTACHED", message: "该 case 已有方案,先解绑再换" },
      { status: 409 },
    );
  }

  const result = await db.$transaction(async (tx) => {
    const s = await tx.solution.create({
      data: {
        user_id: a.session.user.id,
        title: title ?? `${c.title} · 方案`,
        body: text,
        source: "manual",
      },
      select: { id: true },
    });
    await tx.projectCase.update({
      where: { id: c.id },
      data: { solution_id: s.id },
    });
    return { solutionId: s.id };
  });

  return NextResponse.json({ ok: true, solutionId: result.solutionId }, { status: 201 });
}
