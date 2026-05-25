/**
 * POST /api/runs/[id]/attach-solution — 业务端给已完成 run 上传配套方案 docx
 *
 * P5 Phase A · Task 4
 *
 * 鉴权:登录(run owner 或 admin)。
 * Body: multipart/form-data, field=file (docx)
 *
 * 行为:
 *   1. 校验 run 属于当前用户(admin 放行任意 run) + status=completed
 *   2. 复用 /api/detect 的 storage 写盘 + UploadedFile 建表逻辑
 *   3. 建 Solution(source=paired, file_id, user_id=当前用户)
 *   4. 关联 ProjectCase:
 *      - 若 run 已有 case → update case.solution_id (要求 case.solution_id 当前为空,否则 409)
 *      - 若 run 无 case  → 新建 case(source=auto, draft, title=文件名)
 *
 * 约定 P-3:方案非必填(可永远不补);本 endpoint 是补传入口,售前主动用
 *
 * 响应:201 + { caseId, solutionId, fileId }
 *
 * 错误:
 *   400 INVALID_FILE_TYPE / MISSING_FILE / RUN_NOT_COMPLETED / INVALID_MULTIPART
 *   403 FORBIDDEN (非 owner 且非 admin)
 *   404 RUN_NOT_FOUND
 *   409 SOLUTION_ALREADY_ATTACHED (case 已挂方案)
 *   413 FILE_TOO_LARGE
 *   500 INTERNAL_ERROR
 */

import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { getStorage, FileTooLargeError } from "@/lib/platform/storage";
import { isDocxPkZip } from "@/lib/platform/docxValidation";
import { notifyAdmin } from "@/lib/platform/notifier";

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function readMaxUploadBytes(): number {
  const raw = process.env.MAX_UPLOAD_BYTES;
  if (!raw) return 10 * 1024 * 1024;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 10 * 1024 * 1024;
}

function makeFileId(): string {
  return randomUUID().replace(/-/g, "");
}

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: RouteCtx): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const userId = session.user.id;
  const isAdmin = session.user.role === "admin";

  const { id: runId } = await ctx.params;

  // 1. run 校验 + 拉 case
  const run = await db.detectionRun.findUnique({
    where: { id: runId },
    select: {
      id: true,
      user_id: true,
      status: true,
      file: { select: { filename: true } },
      cases: { take: 1, orderBy: { requirement_seq: "asc" as const }, select: { id: true, solution_id: true } },
    },
  });
  if (!run) return NextResponse.json({ error: "RUN_NOT_FOUND" }, { status: 404 });
  if (!isAdmin && run.user_id !== userId) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  if (run.status !== "completed") {
    return NextResponse.json(
      { error: "RUN_NOT_COMPLETED", message: "需求检测未完成,无法挂方案" },
      { status: 400 },
    );
  }
  const existingCase = run.cases[0] ?? null;
  if (existingCase?.solution_id) {
    return NextResponse.json(
      { error: "SOLUTION_ALREADY_ATTACHED", message: "该案例已有方案,先在 admin 解绑再换" },
      { status: 409 },
    );
  }

  // 2. multipart 解析
  let form: FormData;
  try {
    form = await req.formData();
  } catch (e) {
    console.error("[attach-solution] formData parse failed:", e);
    return NextResponse.json(
      {
        error: "INVALID_MULTIPART",
        message: "请求体不是合法的 multipart/form-data",
      },
      { status: 400 },
    );
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "MISSING_FILE", message: "缺少 file 字段或字段不是文件" },
      { status: 400 },
    );
  }

  const isDocxByMime = file.type === DOCX_MIME;
  const isDocxByName = /\.docx$/i.test(file.name);
  if (!isDocxByMime && !isDocxByName) {
    return NextResponse.json(
      {
        error: "INVALID_FILE_TYPE",
        message: "仅支持 .docx 文件",
        receivedType: file.type || "(empty)",
        receivedName: file.name,
      },
      { status: 400 },
    );
  }

  const maxBytes = readMaxUploadBytes();
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: "FILE_TOO_LARGE", message: "文件超过大小限制", size: file.size, maxBytes },
      { status: 413 },
    );
  }

  // 3. 读 buffer + magic bytes 校验 + 写 storage
  const buf = Buffer.from(await file.arrayBuffer());
  if (!isDocxPkZip(buf)) {
    return NextResponse.json(
      { error: "INVALID_FILE", message: "文件格式不是 docx (PK 头校验失败)" },
      { status: 400 },
    );
  }
  const fileId = makeFileId();
  const storage = getStorage();
  let storagePath: string;
  try {
    storagePath = await storage.save(userId, fileId, file.name, buf);
  } catch (e) {
    if (e instanceof FileTooLargeError) {
      return NextResponse.json(
        { error: "FILE_TOO_LARGE", size: e.size, maxBytes: e.maxBytes },
        { status: 413 },
      );
    }
    await notifyAdmin("error", "storage.save failed in attach-solution", {
      userId, fileId, runId, error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "文件存储失败,请重试" },
      { status: 500 },
    );
  }

  // 4. 顺序写 DB:UploadedFile → Solution → ProjectCase(create or attach)
  // 不走 prisma.$transaction:storage 已经在外面,跨边界事务收益小
  let uploaded;
  let solution;
  let caseId: string;
  try {
    uploaded = await db.uploadedFile.create({
      data: {
        id: fileId,
        user_id: userId,
        filename: file.name,
        size: file.size,
        mime_type: file.type || DOCX_MIME,
        storage_path: storagePath,
      },
    });
    solution = await db.solution.create({
      data: {
        user_id: userId,
        file_id: uploaded.id,
        title: file.name.replace(/\.docx?$/i, ""),
        source: "paired",
      },
    });

    if (existingCase) {
      // 已有 case (auto 归档过) → attach solution
      await db.projectCase.update({
        where: { id: existingCase.id },
        data: { solution_id: solution.id },
      });
      caseId = existingCase.id;
    } else {
      // 没归档过(可能 high_count > 0,售前手动想存) → 新建 auto case
      const c = await db.projectCase.create({
        data: {
          requirement_run_id: runId,
          solution_id: solution.id,
          title: run.file.filename.replace(/\.docx?$/i, ""),
          source: "auto",
          outcome: "draft",
        },
        select: { id: true },
      });
      caseId = c.id;
    }
  } catch (e) {
    await notifyAdmin("error", "db create failed in attach-solution", {
      userId, fileId, runId, error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "记录创建失败,请重试" },
      { status: 500 },
    );
  }

  return NextResponse.json(
    { caseId, solutionId: solution.id, fileId: uploaded.id },
    { status: 201 },
  );
}
