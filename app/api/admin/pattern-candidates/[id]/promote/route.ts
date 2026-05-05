/**
 * POST /api/admin/pattern-candidates/[id]/promote —— 把候选模式晋升为标准模块
 *
 * 鉴权:requireAdmin
 *
 * 事务:
 *   1. 拿 candidate (必须 status="pending",且名字 candidate.name 不能与已有 StandardModule.name 冲突)
 *   2. create StandardModule:
 *        name        = candidate.name
 *        version     = "v1.0"
 *        description = candidate.name      (短描述,后续 PM 可改)
 *        content     = candidate.content   (整份 markdown)
 *        promoted_by = session.user.email ?? session.user.id
 *   3. update candidate: status="promoted", promoted_to=newModule.id, reviewer_id, reviewed_at
 *
 * 错误:
 *   404 NOT_FOUND
 *   409 ALREADY_PROMOTED       candidate.status 已是 promoted
 *   409 NAME_CONFLICT          已存在同名 StandardModule
 *
 * 返:{ ok: true, module_id }
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const candidate = await db.patternCandidate.findUnique({
    where: { id },
    select: { id: true, name: true, content: true, status: true, promoted_to: true },
  });
  if (!candidate) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (candidate.status === "promoted" || candidate.promoted_to) {
    return NextResponse.json(
      { error: "ALREADY_PROMOTED", module_id: candidate.promoted_to },
      { status: 409 },
    );
  }

  // 同名校验前置(避开事务里 P2002 的难处理)
  const dup = await db.standardModule.findUnique({
    where: { name: candidate.name },
    select: { id: true },
  });
  if (dup) {
    return NextResponse.json(
      { error: "NAME_CONFLICT", message: `已存在同名标准模块: ${candidate.name}`, module_id: dup.id },
      { status: 409 },
    );
  }

  const promotedBy = a.session.user.email ?? a.session.user.id;

  const result = await db.$transaction(async (tx) => {
    const mod = await tx.standardModule.create({
      data: {
        name: candidate.name,
        version: "v1.0",
        description: candidate.name,
        content: candidate.content,
        is_active: true,
        promoted_by: promotedBy,
      },
      select: { id: true },
    });
    await tx.patternCandidate.update({
      where: { id: candidate.id },
      data: {
        status: "promoted",
        promoted_to: mod.id,
        reviewer_id: a.session.user.id,
        reviewed_at: new Date(),
      },
    });
    return mod;
  });

  return NextResponse.json({ ok: true, module_id: result.id }, { status: 201 });
}
