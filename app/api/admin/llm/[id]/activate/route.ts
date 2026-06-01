/**
 * POST /api/admin/llm/[id]/activate —— 事务激活
 *
 * 一个事务里:把所有 active=false,设当前 active=true。
 * 保证全表至多 1 条 active=true。
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import * as model from "./llmActivateRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:llm_edit");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const exists = await db.lLMConfig.findUnique(model.buildLlmActivateLookupQuery(id));
  if (!exists) return NextResponse.json(model.buildLlmActivateNotFoundBody(), { status: 404 });

  await db.$transaction([
    db.lLMConfig.updateMany(model.buildLlmDeactivateAllArgs()),
    db.lLMConfig.update(model.buildLlmActivateArgs(id, model.getLlmActivateUpdatedBy(a.session.user))),
  ]);
  return NextResponse.json(model.buildLlmActivateSuccessBody());
}
