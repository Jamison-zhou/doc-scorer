import { describe, expect, it } from "vitest";
import {
  formatBytes,
  getActiveFile,
  isUploadingPhase,
  mapApiError,
  MAX_BYTES,
  validateDocxFile,
  type DropzoneFile,
} from "./dropzoneModel";

const fakeFile: DropzoneFile = { name: "需求确认.docx", size: 1024 };

describe("dropzoneModel", () => {
  it("formats byte sizes for upload copy", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(10 * 1024 * 1024)).toBe("10.00 MB");
  });

  it("validates docx extension and size", () => {
    expect(validateDocxFile(fakeFile)).toBeNull();
    expect(validateDocxFile({ name: "需求确认.pdf", size: 1024 })).toBe("只支持 .docx 文件");
    expect(validateDocxFile({ name: "需求确认.docx", size: MAX_BYTES + 1 })).toBe("文件超过 10.00 MB 上限(当前 10.00 MB)");
  });

  it("maps API error payloads to user-facing messages", () => {
    expect(mapApiError({ error: "QUOTA_EXCEEDED", used: 3, limit: 3 })).toBe("今日检测配额已用完(3 / 3),次日 0 点重置");
    expect(mapApiError({ error: "FILE_TOO_LARGE", maxBytes: 1024 })).toBe("文件超过 1.0 KB");
    expect(mapApiError({ error: "INVALID_FILE_TYPE" })).toBe("只支持 .docx 文件");
    expect(mapApiError({ error: "MISSING_FILE" })).toBe("请先选择文件");
    expect(mapApiError({ error: "UNAUTHORIZED" })).toBe("登录已过期,请重新登录");
    expect(mapApiError({ message: "后端返回错误" })).toBe("后端返回错误");
    expect(mapApiError({})).toBe("上传失败,请重试");
  });

  it("derives active file and uploading state from phase", () => {
    expect(getActiveFile({ kind: "idle" })).toBeNull();
    expect(getActiveFile({ kind: "selected", file: fakeFile })).toBe(fakeFile);
    expect(getActiveFile({ kind: "uploading", file: fakeFile })).toBe(fakeFile);
    expect(isUploadingPhase({ kind: "selected", file: fakeFile })).toBe(false);
    expect(isUploadingPhase({ kind: "uploading", file: fakeFile })).toBe(true);
  });
});
