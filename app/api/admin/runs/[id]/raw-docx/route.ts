/**
 * GET /api/admin/runs/[id]/raw-docx
 *
 * 返回指定 run 关联的原始 docx 二进制流, 给后台"查看原文" modal 用
 * (前端用 docx-preview 库渲染 → 95% 还原 Word 视觉)。
 *
 * 跟 preview-html 的区别:
 *   - preview-html: mammoth 服务端转 HTML (~65% 还原, 丢字体/对齐/边框)
 *   - raw-docx: 直接返回 docx 字节流, 前端 docx-preview 渲染 (~95% 还原)
 *
 * 这条路径替换 preview-html (旧路由可删)。
 *
 * 鉴权: module:runlogs (admin / pm)
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { getStorage } from "@/lib/platform/storage";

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

  let buf: Buffer;
  try {
    buf = await getStorage().read(run.file.storage_path);
  } catch (e) {
    return NextResponse.json(
      {
        error: "STORAGE_READ_FAILED",
        message: `读取文件失败: ${(e as Error).message}`,
      },
      { status: 500 },
    );
  }

  // 文件名按 RFC 5987 编码避免中文乱码
  const safeFilename = encodeURIComponent(run.file.filename);
  return new NextResponse(buf as unknown as BodyInit, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `inline; filename*=UTF-8''${safeFilename}`,
      // 文件不变 (uploaded 后 immutable), 前端可缓存; 鉴权在路由层
      "Cache-Control": "private, max-age=300",
    },
  });
}
