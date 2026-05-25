/**
 * POST /api/me/avatar
 *
 * 当前用户上传自己的头像。DB 与磁盘写入失败时互相回滚。
 */

import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import {
  AVATAR_MAX_BYTES,
  saveAvatar,
  deleteAvatarFiles,
  inferExtFromMime,
  detectImageMagicBytes,
  normalizeAvatarBuffer,
} from "@/lib/platform/avatarStorage";

export async function POST(req: NextRequest): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const userId = session.user.id;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "INVALID_FILE", message: "请求格式不对 (需要 multipart/form-data)" },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "INVALID_FILE", message: "缺少 file 字段或不是文件" },
      { status: 400 },
    );
  }

  if (file.size > AVATAR_MAX_BYTES) {
    return NextResponse.json(
      {
        error: "FILE_TOO_LARGE",
        message: `头像不能超过 ${Math.round(AVATAR_MAX_BYTES / 1024 / 1024)} MB (当前 ${(file.size / 1024 / 1024).toFixed(2)} MB)`,
      },
      { status: 400 },
    );
  }

  const mimeExt = inferExtFromMime(file.type);
  if (!mimeExt) {
    return NextResponse.json(
      {
        error: "UNSUPPORTED_FORMAT",
        message: `头像只支持 jpg / png / webp (浏览器声明: ${file.type || "未知"})`,
      },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const actualExt = detectImageMagicBytes(buffer);
  if (!actualExt) {
    return NextResponse.json(
      {
        error: "MAGIC_BYTES_MISMATCH",
        message: "文件实际内容不是合法的 jpg/png/webp 图片",
      },
      { status: 400 },
    );
  }
  const norm = (e: string) => (e === "jpeg" ? "jpg" : e);
  if (norm(mimeExt) !== norm(actualExt)) {
    return NextResponse.json(
      {
        error: "MAGIC_BYTES_MISMATCH",
        message: `文件声明的格式 (${mimeExt}) 跟实际内容 (${actualExt}) 不一致`,
      },
      { status: 400 },
    );
  }

  let normalized: Buffer;
  try {
    normalized = await normalizeAvatarBuffer(buffer, actualExt);
  } catch {
    return NextResponse.json(
      {
        error: "IMAGE_PROCESS_FAILED",
        message: "无法处理该图片，请换一张 jpg/png/webp 重试",
      },
      { status: 400 },
    );
  }

  const ts = Date.now();
  const avatarUrl = `/api/avatar/${userId}?v=${ts}`;

  try {
    await saveAvatar(userId, actualExt, normalized);
  } catch (e) {
    return NextResponse.json(
      {
        error: "STORAGE_WRITE_FAILED",
        message: "保存头像失败，请稍后重试",
      },
      { status: 500 },
    );
  }

  try {
    await db.user.update({
      where: { id: userId },
      data: { avatar_url: avatarUrl },
    });
  } catch (e) {
    try {
      await deleteAvatarFiles(userId);
    } catch {
      // 尽力删刚写入的文件
    }
    return NextResponse.json(
      {
        error: "DB_UPDATE_FAILED",
        message: "更新头像记录失败，请稍后重试",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, avatar_url: avatarUrl });
}
