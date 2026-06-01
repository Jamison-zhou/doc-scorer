import { describe, expect, it } from "vitest";
import { AVATAR_MAX_BYTES } from "@/lib/platform/avatarStorage";
import {
  buildAvatarDbError,
  buildAvatarError,
  buildAvatarInvalidFormError,
  buildAvatarProcessingError,
  buildAvatarStorageError,
  buildAvatarUpdateData,
  buildAvatarUrl,
  getAvatarFileBlocker,
  getAvatarMagicBytesBlocker,
  getAvatarMimeBlocker,
  getAvatarSizeBlocker,
  normalizeAvatarExt,
} from "./avatarRouteModel";

describe("me avatar route model", () => {
  it("builds common avatar error bodies", () => {
    expect(buildAvatarError("INVALID_FILE", "bad file")).toEqual({
      error: "INVALID_FILE",
      message: "bad file",
    });
    expect(buildAvatarInvalidFormError()).toEqual({
      error: "INVALID_FILE",
      message: "请求格式不对 (需要 multipart/form-data)",
    });
    expect(buildAvatarProcessingError()).toEqual({
      error: "IMAGE_PROCESS_FAILED",
      message: "无法处理该图片，请换一张 jpg/png/webp 重试",
    });
    expect(buildAvatarStorageError()).toEqual({
      error: "STORAGE_WRITE_FAILED",
      message: "保存头像失败，请稍后重试",
    });
    expect(buildAvatarDbError()).toEqual({
      error: "DB_UPDATE_FAILED",
      message: "更新头像记录失败，请稍后重试",
    });
  });

  it("blocks missing non-file uploads", () => {
    expect(getAvatarFileBlocker(null)).toEqual({
      status: 400,
      body: buildAvatarError("INVALID_FILE", "缺少 file 字段或不是文件"),
    });
    expect(getAvatarFileBlocker("not-file")).toEqual({
      status: 400,
      body: buildAvatarError("INVALID_FILE", "缺少 file 字段或不是文件"),
    });
    expect(getAvatarFileBlocker(new File(["x"], "avatar.png", { type: "image/png" }))).toBeNull();
  });

  it("blocks files over the avatar size limit", () => {
    expect(getAvatarSizeBlocker(AVATAR_MAX_BYTES)).toBeNull();
    expect(getAvatarSizeBlocker(AVATAR_MAX_BYTES + 10)).toEqual({
      status: 400,
      body: buildAvatarError("FILE_TOO_LARGE", "头像不能超过 2 MB (当前 2.00 MB)"),
    });
  });

  it("blocks unsupported declared mime types", () => {
    expect(getAvatarMimeBlocker("jpg", "image/jpeg")).toBeNull();
    expect(getAvatarMimeBlocker(null, "")).toEqual({
      status: 400,
      body: buildAvatarError("UNSUPPORTED_FORMAT", "头像只支持 jpg / png / webp (浏览器声明: 未知)"),
    });
    expect(getAvatarMimeBlocker(null, "image/gif")).toEqual({
      status: 400,
      body: buildAvatarError("UNSUPPORTED_FORMAT", "头像只支持 jpg / png / webp (浏览器声明: image/gif)"),
    });
  });

  it("blocks missing or mismatched magic bytes", () => {
    expect(getAvatarMagicBytesBlocker("jpg", null)).toEqual({
      status: 400,
      body: buildAvatarError("MAGIC_BYTES_MISMATCH", "文件实际内容不是合法的 jpg/png/webp 图片"),
    });
    expect(getAvatarMagicBytesBlocker("jpeg", "jpg")).toBeNull();
    expect(getAvatarMagicBytesBlocker("png", "webp")).toEqual({
      status: 400,
      body: buildAvatarError("MAGIC_BYTES_MISMATCH", "文件声明的格式 (png) 跟实际内容 (webp) 不一致"),
    });
  });

  it("normalizes avatar extensions and builds output payloads", () => {
    expect(normalizeAvatarExt("jpeg")).toBe("jpg");
    expect(normalizeAvatarExt("webp")).toBe("webp");

    const avatarUrl = buildAvatarUrl("user_123", 12345);
    expect(avatarUrl).toBe("/api/avatar/user_123?v=12345");
    expect(buildAvatarUpdateData(avatarUrl)).toEqual({
      avatar_url: "/api/avatar/user_123?v=12345",
    });
  });
});
