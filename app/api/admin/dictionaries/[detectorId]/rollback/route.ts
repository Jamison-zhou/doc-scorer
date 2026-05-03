/**
 * POST /api/admin/dictionaries/[detectorId]/rollback?version=N
 *
 * 把字典回滚到 history 里 version=N 的内容:
 *   1. history 找 version=N 的 content
 *   2. 当前 dict 内容入 history (作为旧版本归档)
 *   3. dict.update content=旧 + version+1
 *
 * 不真改 history version 号 — 写新 history 行,version 单调递增。
 */

import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

type RouteCtx = { params: Promise<{ detectorId: string }> };

export async function POST(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { detectorId } = await ctx.params;

  const url = new URL(req.url);
  const version = Number(url.searchParams.get("version") ?? "");
  if (!Number.isInteger(version) || version < 1) {
    return NextResponse.json({ error: "INVALID_INPUT", message: "?version 必填且为正整数" }, { status: 400 });
  }

  const dict = await db.dictionary.findFirst({ where: { detector_id: detectorId } });
  if (!dict) return NextResponse.json({ error: "NOT_FOUND", message: "字典不存在" }, { status: 404 });

  const target = await db.dictionaryHistory.findFirst({
    where: { dictionary_id: dict.id, version },
    select: { content: true },
  });
  if (!target) {
    return NextResponse.json({ error: "VERSION_NOT_FOUND", message: `版本 ${version} 不存在` }, { status: 404 });
  }

  const updated_by = a.session.user.email ?? a.session.user.name ?? "admin";
  const newVersion = dict.version + 1;

  await db.$transaction([
    db.dictionaryHistory.create({
      data: {
        dictionary_id: dict.id,
        version: dict.version,
        content: dict.content as object,
        diff: { source: "rollback", rolled_back_to_version: version } as object,
        changed_by: updated_by,
      },
    }),
    db.dictionary.update({
      where: { id: dict.id },
      data: {
        content: target.content as object,
        version: newVersion,
        updated_by,
      },
    }),
  ]);

  return NextResponse.json({ ok: true, version: newVersion });
}
