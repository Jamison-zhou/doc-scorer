/**
 * GET  /api/admin/snapshots  — 列表
 * POST /api/admin/snapshots  — 创建快照 (冻结当前 active LLMConfig + detector versions)
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

const CURRENT_DETECTOR_VERSIONS = {
  d0_holistic: "v1.0",
  d1_numeric_consistency: "v1.0",
  extractor: "v1.0",
  rewriter: "v1.0",
  requirements_breakdown: "v1.0",
};

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:snapshots");
  if (!a.ok) return a.response;
  const items = await db.snapshot.findMany({
    orderBy: { created_at: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      note: true,
      is_auto: true,
      created_by: true,
      created_at: true,
      detector_versions: true,
    },
  });
  return NextResponse.json({ items });
}

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  note: z.string().trim().max(500).optional(),
});

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:snapshots");
  if (!a.ok) return a.response;
  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", message: parsed.error.issues[0]?.message }, { status: 400 });
  }

  // 冻结当前 active LLMConfig
  const activeLlm = await db.lLMConfig.findFirst({
    where: { is_active: true },
    select: {
      name: true, provider: true, base_url: true, model: true,
      temperature: true, timeout_ms: true, retries: true,
    },
  });

  const created_by = a.session.user.email ?? a.session.user.name ?? "admin";

  try {
    const s = await db.snapshot.create({
      data: {
        name: parsed.data.name,
        note: parsed.data.note,
        dictionaries: {} as object, // 历史字段, P5 字典体系已删, 留空
        llm_config: (activeLlm ?? {}) as object,
        detector_versions: CURRENT_DETECTOR_VERSIONS as object,
        is_auto: false,
        created_by,
      },
      select: { id: true, name: true },
    });
    return NextResponse.json({ ok: true, id: s.id }, { status: 201 });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "NAME_TAKEN", message: "快照名已存在" }, { status: 409 });
    }
    throw e;
  }
}
