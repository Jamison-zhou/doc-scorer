/**
 * POST /api/me/avatar
 *
 * 当前用户上传自己的头像。DB 与磁盘写入失败时互相回滚。
 */

import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/platform/auth";
import {
  deleteAvatarFiles,
  detectImageMagicBytes,
  inferExtFromMime,
  normalizeAvatarBuffer,
  saveAvatar,
  type AvatarExt,
} from "@/lib/platform/avatarStorage";
import { db } from "@/lib/platform/db";
import {
  buildAvatarDbError,
  buildAvatarInvalidFormError,
  buildAvatarProcessingError,
  buildAvatarStorageError,
  buildAvatarUpdateData,
  buildAvatarUrl,
  getAvatarFileBlocker,
  getAvatarMagicBytesBlocker,
  getAvatarMimeBlocker,
  getAvatarSizeBlocker,
} from "./avatarRouteModel";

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
    return NextResponse.json(buildAvatarInvalidFormError(), { status: 400 });
  }

  const file = formData.get("file");
  const fileBlocker = getAvatarFileBlocker(file);
  if (fileBlocker) return NextResponse.json(fileBlocker.body, { status: fileBlocker.status });

  const avatarFile = file as File;
  const sizeBlocker = getAvatarSizeBlocker(avatarFile.size);
  if (sizeBlocker) return NextResponse.json(sizeBlocker.body, { status: sizeBlocker.status });

  const mimeExt = inferExtFromMime(avatarFile.type);
  const mimeBlocker = getAvatarMimeBlocker(mimeExt, avatarFile.type);
  if (mimeBlocker) return NextResponse.json(mimeBlocker.body, { status: mimeBlocker.status });
  const declaredExt = mimeExt as AvatarExt;

  const buffer = Buffer.from(await avatarFile.arrayBuffer());
  const actualExt = detectImageMagicBytes(buffer);
  const magicBlocker = getAvatarMagicBytesBlocker(declaredExt, actualExt);
  if (magicBlocker) return NextResponse.json(magicBlocker.body, { status: magicBlocker.status });
  const detectedExt = actualExt as AvatarExt;

  let normalized: Buffer;
  try {
    normalized = await normalizeAvatarBuffer(buffer, detectedExt);
  } catch {
    return NextResponse.json(buildAvatarProcessingError(), { status: 400 });
  }

  const avatarUrl = buildAvatarUrl(userId, Date.now());

  try {
    await saveAvatar(userId, detectedExt, normalized);
  } catch {
    return NextResponse.json(buildAvatarStorageError(), { status: 500 });
  }

  try {
    await db.user.update({
      where: { id: userId },
      data: buildAvatarUpdateData(avatarUrl),
    });
  } catch {
    try {
      await deleteAvatarFiles(userId);
    } catch {
      // 尽力删刚写入的文件
    }
    return NextResponse.json(buildAvatarDbError(), { status: 500 });
  }

  return NextResponse.json({ ok: true, avatar_url: avatarUrl });
}
