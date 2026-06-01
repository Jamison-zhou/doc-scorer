/**
 * GET /api/admin/runs/[id]/preview-pdf
 *
 * docx → PDF (Word COM 转换), 给后台"查看原文" modal 用 iframe 嵌。
 */

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/platform/db";
import { requirePermission } from "@/lib/platform/permissions";
import { getStorage } from "@/lib/platform/storage";
import { docxToPdfViaWord } from "@/lib/platform/wordToPdf";
import {
  buildInlineFileHeaders,
  buildPdfConvertFailedBody,
  buildStorageReadFailedBody,
  getRunFileBlocker,
  toPreviewPdfFilename,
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
  let docxBuf: Buffer;
  try {
    docxBuf = await getStorage().read(file.storage_path);
  } catch (e) {
    return NextResponse.json(buildStorageReadFailedBody(e), { status: 500 });
  }

  let pdfBuf: Buffer;
  try {
    pdfBuf = await docxToPdfViaWord(docxBuf);
  } catch (e) {
    return NextResponse.json(buildPdfConvertFailedBody(e), { status: 500 });
  }

  return new NextResponse(pdfBuf as unknown as BodyInit, {
    headers: buildInlineFileHeaders("application/pdf", toPreviewPdfFilename(file.filename)),
  });
}
