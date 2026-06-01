import { describe, expect, it } from "vitest";
import {
  buildInlineFileHeaders,
  buildPdfConvertFailedBody,
  buildRunFileError,
  buildStorageReadFailedBody,
  getRunFileBlocker,
  toPreviewPdfFilename,
} from "./runFileResponseModel";

describe("admin run file response model", () => {
  it("blocks missing runs, deleted files, and unsupported formats", () => {
    expect(getRunFileBlocker(null)).toEqual({
      status: 404,
      body: buildRunFileError("NOT_FOUND", "检测记录不存在"),
    });
    expect(getRunFileBlocker({ file: null })).toEqual({
      status: 410,
      body: buildRunFileError("FILE_DELETED", "原文档已被清理, 无法在线查看"),
    });
    expect(getRunFileBlocker({ file: { filename: "old.docx", deleted_at: new Date() } })).toEqual({
      status: 410,
      body: buildRunFileError("FILE_DELETED", "原文档已被清理, 无法在线查看"),
    });
    expect(getRunFileBlocker({ file: { filename: "note.pdf", deleted_at: null } })).toEqual({
      status: 415,
      body: buildRunFileError("UNSUPPORTED_FORMAT", "在线查看仅支持 .docx 文件"),
    });
    expect(getRunFileBlocker({ file: { filename: "需求确认单.DOCX", deleted_at: null } })).toBeNull();
  });

  it("builds storage and PDF conversion error bodies", () => {
    expect(buildStorageReadFailedBody(new Error("disk offline"))).toEqual({
      error: "STORAGE_READ_FAILED",
      message: "读取文件失败: disk offline",
    });
    expect(buildPdfConvertFailedBody(new Error("word missing"))).toEqual({
      error: "PDF_CONVERT_FAILED",
      message: "Word 转 PDF 失败 (服务器需装 Microsoft Word): word missing",
    });
  });

  it("derives PDF filenames from docx names", () => {
    expect(toPreviewPdfFilename("需求确认单.docx")).toBe("需求确认单.pdf");
    expect(toPreviewPdfFilename("A.DOCX")).toBe("A.pdf");
  });

  it("builds RFC 5987 inline file headers", () => {
    expect(buildInlineFileHeaders("application/pdf", "需求确认单.pdf")).toEqual({
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline; filename*=UTF-8''%E9%9C%80%E6%B1%82%E7%A1%AE%E8%AE%A4%E5%8D%95.pdf",
      "Cache-Control": "private, max-age=300",
    });
  });
});
