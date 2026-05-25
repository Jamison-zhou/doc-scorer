/**
 * lib/platform/avatarStorage.ts
 *
 * 头像图片落盘 (跟 docx 业务文件分开管理)。
 *
 * 路径策略: <UPLOAD_DIR>/avatars/<userId>.<ext>
 *   - 每用户最多 1 张, 新上传覆盖旧的 (旧扩展名不同也要先删)
 *   - 扩展名白名单: jpg / png / webp (拒 svg 防 XSS)
 *
 * 安全:
 *   - userId 必须匹配 SAFE_ID (cuid 字符集)
 *   - resolveAbsolute 防 path traversal
 *   - Magic bytes 校验由 API 层做 (这层只信任输入)
 *
 * 跟 lib/platform/storage.ts (docx 业务文件) 分开的原因:
 *   - 业务语义不同 (元数据 vs 业务输入)
 *   - 大小上限不同 (头像 2MB vs docx 10MB)
 *   - 格式白名单不同
 */

import { promises as fs } from "fs";
import path from "path";

const DEFAULT_UPLOAD_DIR = "./uploads";

/** 默认头像 2MB 上限 (头像缩略图不需要更大) */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** 落盘前统一裁成正方形边长 (中心裁剪) */
export const AVATAR_SIZE = 256;

/** 允许的图片扩展名 (注意: svg 排除, 含 <script> 会 XSS) */
export const AVATAR_ALLOWED_EXTS = ["jpg", "jpeg", "png", "webp"] as const;
export type AvatarExt = (typeof AVATAR_ALLOWED_EXTS)[number];

/** Content-Type → 扩展名映射 */
export const AVATAR_MIME_TO_EXT: Record<string, AvatarExt> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** 扩展名 → Content-Type 映射 (反向, 用于 GET 时设响应头) */
export const AVATAR_EXT_TO_MIME: Record<AvatarExt, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const SAFE_USER_ID = /^[A-Za-z0-9_-]+$/;

function getRoot(): string {
  return path.resolve(process.env.UPLOAD_DIR ?? DEFAULT_UPLOAD_DIR);
}

function avatarsDir(): string {
  return path.join(getRoot(), "avatars");
}

function resolveAvatarPath(userId: string, ext: string): string {
  if (!SAFE_USER_ID.test(userId)) {
    throw new Error(`invalid userId: ${userId}`);
  }
  const abs = path.resolve(avatarsDir(), `${userId}.${ext}`);
  // 防 traversal: 解析后必须仍在 avatars 目录下
  const dirResolved = path.resolve(avatarsDir());
  if (!abs.startsWith(dirResolved + path.sep) && abs !== dirResolved) {
    throw new Error(`path traversal detected: ${userId}.${ext}`);
  }
  return abs;
}

/**
 * 落盘一张头像, 同时**删除该用户其他扩展名的旧头像**, 防止 user.avatar_url 切换后旧文件残留。
 * 返回: 相对路径 `avatars/<userId>.<ext>` (供 user.avatar_url 之外的内部追溯用; UI 端用 /api/avatar/[userId] 读)
 */
export async function saveAvatar(
  userId: string,
  ext: AvatarExt,
  buffer: Buffer,
): Promise<string> {
  if (!AVATAR_ALLOWED_EXTS.includes(ext)) {
    throw new Error(`unsupported avatar ext: ${ext}`);
  }
  if (buffer.byteLength > AVATAR_MAX_BYTES) {
    throw new Error(`avatar size ${buffer.byteLength} > limit ${AVATAR_MAX_BYTES}`);
  }
  const dir = avatarsDir();
  await fs.mkdir(dir, { recursive: true });

  // 先删该用户其他扩展名的旧头像
  await deleteAvatarFiles(userId);

  const abs = resolveAvatarPath(userId, ext);
  await fs.writeFile(abs, buffer);
  return `avatars/${userId}.${ext}`;
}

/**
 * 删除该用户的所有头像文件 (任意扩展名)。idempotent。
 * 给"重新上传"和"删用户"场景共用。
 */
export async function deleteAvatarFiles(userId: string): Promise<void> {
  if (!SAFE_USER_ID.test(userId)) return;
  for (const ext of AVATAR_ALLOWED_EXTS) {
    const abs = resolveAvatarPath(userId, ext);
    try {
      await fs.unlink(abs);
    } catch (e: unknown) {
      if ((e as NodeJS.ErrnoException)?.code !== "ENOENT") {
        // 只忽略 "不存在", 其他错 (权限等) 透传
        throw e;
      }
    }
  }
}

/**
 * 查找该用户的头像文件 (返回扩展名 + 路径); 没找到返回 null。
 * 给 GET /api/avatar/[userId] 用 — 不依赖 user.avatar_url 的精确扩展名。
 */
export async function findAvatarFile(
  userId: string,
): Promise<{ ext: AvatarExt; absPath: string } | null> {
  if (!SAFE_USER_ID.test(userId)) return null;
  for (const ext of AVATAR_ALLOWED_EXTS) {
    const abs = resolveAvatarPath(userId, ext);
    try {
      await fs.access(abs);
      return { ext, absPath: abs };
    } catch {
      // 试下一个扩展
    }
  }
  return null;
}

/**
 * 根据 Content-Type 推断扩展名。返回 null 表示不支持。
 * 用 mime 而非文件后缀判断, 因为浏览器 multipart upload 的 Content-Type 比文件名靠谱。
 */
export function inferExtFromMime(contentType: string | null | undefined): AvatarExt | null {
  if (!contentType) return null;
  const ct = contentType.split(";")[0]!.trim().toLowerCase();
  return AVATAR_MIME_TO_EXT[ct] ?? null;
}

/**
 * Magic bytes 校验 (前 12 字节). 防止用户改后缀绕过 mime 校验。
 * 返回真实的扩展名, 不匹配返 null。
 */
export function detectImageMagicBytes(buffer: Buffer): AvatarExt | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png";
  }
  // WEBP: "RIFF" + 4 byte size + "WEBP"
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

/**
 * 将任意合法头像裁成 AVATAR_SIZE×AVATAR_SIZE 正方形后落盘。
 * 按 magic 推断的 ext 输出对应编码；失败抛错由 API 层映射为 400/500。
 */
export async function normalizeAvatarBuffer(
  buffer: Buffer,
  ext: AvatarExt,
): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  let img = sharp(buffer).rotate().resize(AVATAR_SIZE, AVATAR_SIZE, {
    fit: "cover",
    position: "centre",
  });
  if (ext === "jpg" || ext === "jpeg") {
    img = img.jpeg({ quality: 85, mozjpeg: true });
  } else if (ext === "png") {
    img = img.png({ compressionLevel: 9 });
  } else {
    img = img.webp({ quality: 85 });
  }
  const out = await img.toBuffer();
  if (out.byteLength > AVATAR_MAX_BYTES) {
    throw new Error(`normalized avatar ${out.byteLength} > limit ${AVATAR_MAX_BYTES}`);
  }
  return out;
}
