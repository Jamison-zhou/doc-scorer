import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { encryptApiKey } from "@/lib/platform/llm";
import { getConfig } from "@/lib/platform/config";
import {
  buildDeleteLlmConfigResponse,
  buildLlmConfigDeleteBlocker,
  buildLlmConfigUpdateData,
  buildLlmModelDuplicateBody,
  buildLlmNameDuplicateBody,
  buildLlmPatchResponse,
  buildNoEncryptionKeyBody,
  getLlmUniqueConflictBody,
  getNextProviderModel,
  isPrismaRecordNotFoundError,
  llmConfigPatchSchema,
} from "./llmDetailRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:llm_edit");
  if (!a.ok) return a.response;

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }

  const parsed = llmConfigPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "校验失败" },
      { status: 400 },
    );
  }
  const input = parsed.data;

  if (input.name !== undefined) {
    const dup = await db.lLMConfig.findFirst({
      where: { name: input.name, NOT: { id } },
      select: { id: true },
    });
    if (dup) return NextResponse.json(buildLlmNameDuplicateBody(input.name), { status: 409 });
  }

  let encryptedApiKey: string | undefined;
  if (input.api_key !== undefined) {
    try {
      encryptedApiKey = encryptApiKey(input.api_key, getConfig().llmEncryption.key);
    } catch (error) {
      console.error("[/api/admin/llm/[id]] getConfig failed:", error);
      return NextResponse.json(buildNoEncryptionKeyBody(), { status: 500 });
    }
  }

  if (input.provider !== undefined || input.model !== undefined) {
    const current = await db.lLMConfig.findUnique({ where: { id }, select: { provider: true, model: true } });
    if (!current) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

    const next = getNextProviderModel({ current, input });
    const dup = await db.lLMConfig.findFirst({
      where: { provider: next.provider, model: next.model, NOT: { id } },
      select: { name: true },
    });
    if (dup) {
      return NextResponse.json(buildLlmModelDuplicateBody(next.provider, next.model, dup.name), { status: 409 });
    }
  }

  try {
    const u = await db.lLMConfig.update({
      where: { id },
      data: buildLlmConfigUpdateData(input, a.session.user.email ?? "admin", encryptedApiKey),
      select: { id: true },
    });
    return NextResponse.json(buildLlmPatchResponse(u.id));
  } catch (error) {
    const uniqueConflictBody = getLlmUniqueConflictBody(error);
    if (uniqueConflictBody) return NextResponse.json(uniqueConflictBody, { status: 409 });
    if (isPrismaRecordNotFoundError(error)) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    console.error("[/api/admin/llm/[id]] update failed:", error);
    return NextResponse.json({ error: "DB_ERROR", message: "保存配置失败，请稍后重试" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:llm_edit");
  if (!a.ok) return a.response;

  const { id } = await ctx.params;
  const config = await db.lLMConfig.findUnique({ where: { id }, select: { is_active: true } });
  const blocker = buildLlmConfigDeleteBlocker(config);
  if (blocker) return NextResponse.json(blocker.body, { status: blocker.status });

  await db.lLMConfig.delete({ where: { id } });
  return NextResponse.json(buildDeleteLlmConfigResponse());
}
