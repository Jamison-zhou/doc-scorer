/**
 * GET /api/admin/dictionaries/[detectorId] —— 单字典 + 历史
 * PUT /api/admin/dictionaries/[detectorId] —— 保存新版本
 *
 * PUT 行为:
 *   1. 把当前 dict 当前 content 写入 DictionaryHistory (version=旧)
 *   2. dict.update content + version+1 + updated_by + updated_at
 *
 * 不存在 dict:PUT 时新建(version=1,直接 create)。
 * Body: { content: <JSON>, note?: string }
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

const putSchema = z.object({
  content: z.unknown(),
  note: z.string().max(500).optional(),
});

type RouteCtx = { params: Promise<{ detectorId: string }> };

const KNOWN_DETECTORS = new Set([
  "D2_term_drift", "D4_vague_word", "D5_boundary_handling",
  "D6_device_spec", "D7_platform_consistency", "D10_empty_reason",
]);

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { detectorId } = await ctx.params;
  if (!KNOWN_DETECTORS.has(detectorId)) {
    return NextResponse.json({ error: "UNKNOWN_DETECTOR" }, { status: 404 });
  }

  const dict = await db.dictionary.findFirst({ where: { detector_id: detectorId } });
  const history = dict
    ? await db.dictionaryHistory.findMany({
        where: { dictionary_id: dict.id },
        orderBy: { changed_at: "desc" },
        take: 30,
      })
    : [];
  return NextResponse.json({
    dictionary: dict
      ? {
          id: dict.id,
          detector_id: dict.detector_id,
          name: dict.name,
          version: dict.version,
          content: dict.content,
          updated_by: dict.updated_by,
          updated_at: dict.updated_at.toISOString(),
        }
      : null,
    history: history.map((h) => ({
      id: h.id,
      version: h.version,
      changed_by: h.changed_by,
      changed_at: h.changed_at.toISOString(),
      diff: h.diff,
    })),
  });
}

export async function PUT(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { detectorId } = await ctx.params;
  if (!KNOWN_DETECTORS.has(detectorId)) {
    return NextResponse.json({ error: "UNKNOWN_DETECTOR" }, { status: 404 });
  }

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "校验失败" },
      { status: 400 },
    );
  }
  const { content, note } = parsed.data;
  const updated_by = a.session.user.email ?? a.session.user.name ?? "admin";

  const existing = await db.dictionary.findFirst({ where: { detector_id: detectorId } });
  if (!existing) {
    // 首次保存 — 直接 create version=1
    const created = await db.dictionary.create({
      data: {
        detector_id: detectorId,
        name: detectorId,
        content: content as object,
        version: 1,
        updated_by,
      },
      select: { id: true, version: true },
    });
    return NextResponse.json({ ok: true, id: created.id, version: created.version }, { status: 201 });
  }

  // 已存在 — 把旧版本写 history,然后 update
  const newVersion = existing.version + 1;
  await db.$transaction([
    db.dictionaryHistory.create({
      data: {
        dictionary_id: existing.id,
        version: existing.version,
        content: existing.content as object,
        diff: { source: "ui", note: note ?? null, prev_size: jsonSize(existing.content), next_size: jsonSize(content) } as object,
        changed_by: updated_by,
      },
    }),
    db.dictionary.update({
      where: { id: existing.id },
      data: {
        content: content as object,
        version: newVersion,
        updated_by,
      },
    }),
  ]);
  return NextResponse.json({ ok: true, id: existing.id, version: newVersion });
}

function jsonSize(v: unknown): number {
  try { return JSON.stringify(v).length; } catch { return -1; }
}
