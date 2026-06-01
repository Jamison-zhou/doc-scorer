import { AVATAR_MAX_BYTES, type AvatarExt } from "@/lib/platform/avatarStorage";

export type AvatarErrorCode =
  | "INVALID_FILE"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FORMAT"
  | "MAGIC_BYTES_MISMATCH"
  | "IMAGE_PROCESS_FAILED"
  | "STORAGE_WRITE_FAILED"
  | "DB_UPDATE_FAILED";

export interface AvatarErrorBody {
  error: AvatarErrorCode;
  message: string;
}

export interface AvatarBlocker {
  status: 400;
  body: AvatarErrorBody;
}

export function buildAvatarError(error: AvatarErrorCode, message: string): AvatarErrorBody {
  return { error, message };
}

export function buildAvatarInvalidFormError(): AvatarErrorBody {
  return buildAvatarError("INVALID_FILE", "请求格式不对 (需要 multipart/form-data)");
}

export function getAvatarFileBlocker(file: FormDataEntryValue | null): AvatarBlocker | null {
  if (!(file instanceof File)) {
    return {
      status: 400,
      body: buildAvatarError("INVALID_FILE", "缺少 file 字段或不是文件"),
    };
  }

  return null;
}

export function getAvatarSizeBlocker(fileSize: number): AvatarBlocker | null {
  if (fileSize <= AVATAR_MAX_BYTES) return null;

  return {
    status: 400,
    body: buildAvatarError(
      "FILE_TOO_LARGE",
      `头像不能超过 ${Math.round(AVATAR_MAX_BYTES / 1024 / 1024)} MB (当前 ${(fileSize / 1024 / 1024).toFixed(2)} MB)`,
    ),
  };
}

export function getAvatarMimeBlocker(mimeExt: AvatarExt | null, declaredType: string): AvatarBlocker | null {
  if (mimeExt) return null;

  return {
    status: 400,
    body: buildAvatarError(
      "UNSUPPORTED_FORMAT",
      `头像只支持 jpg / png / webp (浏览器声明: ${declaredType || "未知"})`,
    ),
  };
}

export function normalizeAvatarExt(ext: AvatarExt): string {
  return ext === "jpeg" ? "jpg" : ext;
}

export function getAvatarMagicBytesBlocker(
  mimeExt: AvatarExt,
  actualExt: AvatarExt | null,
): AvatarBlocker | null {
  if (!actualExt) {
    return {
      status: 400,
      body: buildAvatarError("MAGIC_BYTES_MISMATCH", "文件实际内容不是合法的 jpg/png/webp 图片"),
    };
  }

  if (normalizeAvatarExt(mimeExt) !== normalizeAvatarExt(actualExt)) {
    return {
      status: 400,
      body: buildAvatarError(
        "MAGIC_BYTES_MISMATCH",
        `文件声明的格式 (${mimeExt}) 跟实际内容 (${actualExt}) 不一致`,
      ),
    };
  }

  return null;
}

export function buildAvatarProcessingError(): AvatarErrorBody {
  return buildAvatarError("IMAGE_PROCESS_FAILED", "无法处理该图片，请换一张 jpg/png/webp 重试");
}

export function buildAvatarStorageError(): AvatarErrorBody {
  return buildAvatarError("STORAGE_WRITE_FAILED", "保存头像失败，请稍后重试");
}

export function buildAvatarDbError(): AvatarErrorBody {
  return buildAvatarError("DB_UPDATE_FAILED", "更新头像记录失败，请稍后重试");
}

export function buildAvatarUrl(userId: string, timestamp: number): string {
  return `/api/avatar/${userId}?v=${timestamp}`;
}

export function buildAvatarUpdateData(avatarUrl: string) {
  return { avatar_url: avatarUrl };
}
