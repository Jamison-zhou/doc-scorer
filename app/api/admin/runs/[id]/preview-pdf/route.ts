/**
 * GET /api/admin/runs/[id]/preview-pdf
 *
 * docx → PDF (Word COM 转换), 给后台"查看原文" modal 用 iframe 嵌.
 * 还原度 99%+, 跟 Word 打印一致.
 *
 * 仅 Windows Server 部署可用. Linux 部署调用会 throw, 前端降级到 docx-preview.
 *
 * 鉴权: module:runlogs (admin / pm)
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { getStorage } from "@/lib/platform/storage";
import { docxToPdfViaWord } from "@/lib/platform/wordToPdf";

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
  if (!run) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "检测记录不存在" },
      { status: 404 },
    );
  }
  if (!run.file || run.file.deleted_at) {
    return NextResponse.json(
      { error: "FILE_DELETED", message: "原文档已被清理, 无法在线查看" },
      { status: 410 },
    );
  }
  if (!/\.docx$/i.test(run.file.filename)) {
    return NextResponse.json(
      { error: "UNSUPPORTED_FORMAT", message: "在线查看仅支持 .docx 文件" },
      { status: 415 },
    );
  }

  let docxBuf: Buffer;
  try {
    docxBuf = await getStorage().read(run.file.storage_path);
  } catch (e) {
    return NextResponse.json(
      {
        error: "STORAGE_READ_FAILED",
        message: `读取文件失败: ${(e as Error).message}`,
      },
      { status: 500 },
    );
  }

  let pdfBuf: Buffer;
  try {
    pdfBuf = await docxToPdfViaWord(docxBuf);
  } catch (e) {
    return NextResponse.json(
      {
        error: "PDF_CONVERT_FAILED",
        message: `Word 转 PDF 失败 (服务器需装 Microsoft Word): ${(e as Error).message}`,
      },
      { status: 500 },
    );
  }

  // PDF 文件名 — 把 .docx 替换为 .pdf 给浏览器 PDF viewer 用
  const pdfFilename = run.file.filename.replace(/\.docx$/i, ".pdf");
  const safeFilename = encodeURIComponent(pdfFilename);
  return new NextResponse(pdfBuf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${safeFilename}`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
