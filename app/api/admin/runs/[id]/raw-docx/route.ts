/**
 * GET /api/admin/runs/[id]/raw-docx
 *
 * 返回指定 run 关联的原始 docx 二进制流, 给后台"查看原文" modal 用。
 */

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/platform/db";
import { requirePermission } from "@/lib/platform/permissions";
import { getStorage } from "@/lib/platform/storage";
import {
  buildInlineFileHeaders,
  buildStorageReadFailedBody,
  getRunFileBlocker,
} from "../runFileResponseModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("module:runlogs");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const run = await db.detectionRun.findUnique({
    where: { id },
    select: {
      id: true,
      file: {
        select: { filename: true, storage_path: true, deleted_at: true },
      },
    },
  });
  const blocker = getRunFileBlocker(run);
  if (blocker) return NextResponse.json(blocker.body, { status: blocker.status });

  const file = run!.file!;
  let buf: Buffer;
  try {
    buf = await getStorage().read(file.storage_path);
  } catch (e) {
    return NextResponse.json(buildStorageReadFailedBody(e), { status: 500 });
  }

  return new NextResponse(buf as unknown as BodyInit, {
    headers: buildInlineFileHeaders(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      file.filename,
    ),
  });
}
