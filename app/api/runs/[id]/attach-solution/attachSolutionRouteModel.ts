export const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface AttachSolutionCaseRef {
  id: string;
  solution_id: string | null;
}

export interface AttachSolutionRunRef {
  user_id: string;
  status: string;
  cases: AttachSolutionCaseRef[];
}

export interface AttachSolutionRunBlocker {
  status: 400 | 403 | 409;
  body: {
    error: "FORBIDDEN" | "RUN_NOT_COMPLETED" | "SOLUTION_ALREADY_ATTACHED";
    message?: string;
  };
}

export interface UploadedSolutionFileDataOptions {
  fileId: string;
  userId: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  storagePath: string;
}

export function readMaxAttachSolutionUploadBytes(raw = process.env.MAX_UPLOAD_BYTES): number {
  if (!raw) return DEFAULT_MAX_UPLOAD_BYTES;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_MAX_UPLOAD_BYTES;
}

export function formatAttachSolutionFileId(uuid: string): string {
  return uuid.replace(/-/g, "");
}

export function isSupportedSolutionDocx(file: Pick<File, "type" | "name">): boolean {
  return file.type === DOCX_MIME || /\.docx$/i.test(file.name);
}

export function getAttachSolutionRunBlocker({
  run,
  userId,
  isAdmin,
}: {
  run: AttachSolutionRunRef;
  userId: string;
  isAdmin: boolean;
}): AttachSolutionRunBlocker | null {
  if (!isAdmin && run.user_id !== userId) {
    return { status: 403, body: { error: "FORBIDDEN" } };
  }

  if (run.status !== "completed") {
    return {
      status: 400,
      body: { error: "RUN_NOT_COMPLETED", message: "需求检测未完成,无法挂方案" },
    };
  }

  if (run.cases[0]?.solution_id) {
    return {
      status: 409,
      body: {
        error: "SOLUTION_ALREADY_ATTACHED",
        message: "该案例已有方案,先在 admin 解绑再换",
      },
    };
  }

  return null;
}

export function deriveSolutionTitle(filename: string): string {
  return filename.replace(/\.docx?$/i, "");
}

export function buildUploadedSolutionFileData({
  fileId,
  userId,
  fileName,
  fileSize,
  fileType,
  storagePath,
}: UploadedSolutionFileDataOptions) {
  return {
    id: fileId,
    user_id: userId,
    filename: fileName,
    size: fileSize,
    mime_type: fileType || DOCX_MIME,
    storage_path: storagePath,
  };
}

export function buildSolutionCreateData(userId: string, fileId: string, filename: string) {
  return {
    user_id: userId,
    file_id: fileId,
    title: deriveSolutionTitle(filename),
    source: "paired" as const,
  };
}

export function buildProjectCaseCreateData(runId: string, solutionId: string, filename: string) {
  return {
    requirement_run_id: runId,
    solution_id: solutionId,
    title: deriveSolutionTitle(filename),
    source: "auto" as const,
    outcome: "draft" as const,
  };
}
