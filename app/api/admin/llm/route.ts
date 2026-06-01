import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { decryptApiKey, encryptApiKey } from "@/lib/platform/llm";
import { getConfig } from "@/lib/platform/config";
import {
  buildLlmConfigCreateData,
  buildLlmConfigCreateResponse,
  buildLlmConfigListItems,
  buildLlmModelDuplicateBody,
  buildLlmNameDuplicateBody,
  buildNoEncryptionKeyBody,
  llmConfigCreateSchema,
} from "./llmRouteModel";

export async function GET() {
  const a = await requirePermission("module:llm");
  if (!a.ok) return a.response;

  const list = await db.lLMConfig.findMany({ orderBy: { updated_at: "desc" }, take: 100 });
  const cfg = (() => {
    try {
      return getConfig();
    } catch {
      return null;
    }
  })();

  return NextResponse.json({
    items: buildLlmConfigListItems(list, cfg?.llmEncryption.key, decryptApiKey),
  });
}

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:llm_edit");
  if (!a.ok) return a.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }

  const parsed = llmConfigCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "校验失败" },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const nameDup = await db.lLMConfig.findUnique({ where: { name: input.name } });
  if (nameDup) return NextResponse.json(buildLlmNameDuplicateBody(input.name), { status: 409 });

  const modelDup = await db.lLMConfig.findFirst({ where: { provider: input.provider, model: input.model } });
  if (modelDup) {
    return NextResponse.json(
      buildLlmModelDuplicateBody(input.provider, input.model, modelDup.name),
      { status: 409 },
    );
  }

  let cfg: ReturnType<typeof getConfig>;
  try {
    cfg = getConfig();
  } catch (error) {
    console.error("[/api/admin/llm] getConfig failed:", error);
    return NextResponse.json(buildNoEncryptionKeyBody(), { status: 500 });
  }

  const created = await db.lLMConfig.create({
    data: buildLlmConfigCreateData(
      input,
      encryptApiKey(input.api_key, cfg.llmEncryption.key),
      a.session.user.email ?? a.session.user.name ?? "admin",
    ),
    select: { id: true, name: true },
  });

  return NextResponse.json(buildLlmConfigCreateResponse(created), { status: 201 });
}
