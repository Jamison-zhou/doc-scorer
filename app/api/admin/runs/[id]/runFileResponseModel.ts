export type RunFileErrorCode =
  | "NOT_FOUND"
  | "FILE_DELETED"
  | "UNSUPPORTED_FORMAT"
  | "STORAGE_READ_FAILED"
  | "PDF_CONVERT_FAILED";

export interface RunFileErrorBody {
  error: RunFileErrorCode;
  message: string;
}

export interface RunFileBlocker {
  status: 404 | 410 | 415;
  body: RunFileErrorBody;
}

export interface RunFileRecord {
  file: {
    filename: string;
    deleted_at: Date | string | null;
  } | null;
}

export function buildRunFileError(error: RunFileErrorCode, message: string): RunFileErrorBody {
  return { error, message };
}

export function getRunFileBlocker(run: RunFileRecord | null): RunFileBlocker | null {
  if (!run) {
    return { status: 404, body: buildRunFileError("NOT_FOUND", "检测记录不存在") };
  }

  if (!run.file || run.file.deleted_at) {
    return { status: 410, body: buildRunFileError("FILE_DELETED", "原文档已被清理, 无法在线查看") };
  }

  if (!/\.docx$/i.test(run.file.filename)) {
    return { status: 415, body: buildRunFileError("UNSUPPORTED_FORMAT", "在线查看仅支持 .docx 文件") };
  }

  return null;
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function buildStorageReadFailedBody(error: unknown): RunFileErrorBody {
  return buildRunFileError("STORAGE_READ_FAILED", `读取文件失败: ${getErrorMessage(error)}`);
}

export function buildPdfConvertFailedBody(error: unknown): RunFileErrorBody {
  return buildRunFileError(
    "PDF_CONVERT_FAILED",
    `Word 转 PDF 失败 (服务器需装 Microsoft Word): ${getErrorMessage(error)}`,
  );
}

export function toPreviewPdfFilename(filename: string): string {
  return filename.replace(/\.docx$/i, ".pdf");
}

export function buildInlineFileHeaders(contentType: string, filename: string): Record<string, string> {
  return {
    "Content-Type": contentType,
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
    "Cache-Control": "private, max-age=300",
  };
}
