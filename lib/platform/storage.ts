/**
 * lib/platform/storage.ts
 *
 * 文件存储抽象 + LocalDiskStorage 实现(P3 Task 8)。
 * 路径策略:{UPLOAD_DIR}/{userId}/{fileId}.{ext}(用户隔离)
 * 大小限制:MAX_UPLOAD_BYTES env(默认 10 MB),超过 throw FileTooLargeError
 *
 * 安全:userId / fileId 必须匹配 SAFE_ID,resolveAbsolute 防 path traversal。
 * 后续(P5)可加 S3Storage / OSSStorage,只要实现同一 Storage interface。
 */

// 注:不用 node: 协议前缀 — Next.js 14 edge runtime webpack 不识别(nodejs runtime OK 但 edge bundle 编译时爆 UnhandledSchemeError)
import { promises as fs } from "fs";
import path from "path";

/** 业务可识别的"文件超限"错误,API 层应映射成 413 Payload Too Large */
export class FileTooLargeError extends Error {
  readonly code = "FILE_TOO_LARGE" as const;
  constructor(public readonly size: number, public readonly maxBytes: number) {
    super(`file size ${size} exceeds limit ${maxBytes}`);
    this.name = "FileTooLargeError";
  }
}

export interface Storage {
  /**
   * 写入文件,返回相对路径(如 "u1/f1.docx"),供 DB 持久化。
   * 超过 maxBytes 抛 FileTooLargeError;权限/磁盘错误透传。
   */
  save(userId: string, fileId: string, originalName: string, data: Buffer): Promise<string>;
  /** 读回 buffer */
  read(relPath: string): Promise<Buffer>;
  /** 删除(idempotent:不存在不抛) */
  delete(relPath: string): Promise<void>;
  /** 检查是否存在 */
  exists(relPath: string): Promise<boolean>;
  /** 把 relPath 解析成绝对路径(已做 traversal 校验) */
  resolveAbsolute(relPath: string): string;
}

/** userId / fileId 安全字符集:字母、数字、下划线、短横 */
const SAFE_ID = /^[A-Za-z0-9_-]+$/;

/** 默认 10 MB,跟 .env.local.example 一致 */
const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function readMaxUploadBytes(): number {
  const raw = process.env.MAX_UPLOAD_BYTES;
  if (!raw) return DEFAULT_MAX_UPLOAD_BYTES;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MAX_UPLOAD_BYTES;
  return Math.floor(n);
}

export class LocalDiskStorage implements Storage {
  private readonly maxBytes: number;

  constructor(private readonly root: string, opts?: { maxBytes?: number }) {
    this.maxBytes = opts?.maxBytes ?? readMaxUploadBytes();
  }

  /** 从原始文件名提取扩展名(白名单 docx/pdf/txt;未识别返回 "") */
  private extOf(name: string): string {
    const m = /\.(docx|pdf|txt)$/i.exec(name);
    return m ? `.${m[1].toLowerCase()}` : "";
  }

  async save(userId: string, fileId: string, originalName: string, data: Buffer): Promise<string> {
    if (!SAFE_ID.test(userId) || !SAFE_ID.test(fileId)) {
      throw new Error(`invalid id: userId=${userId} fileId=${fileId}`);
    }
    // 在落盘前检查 size——避免写半截再回滚
    if (data.byteLength > this.maxBytes) {
      throw new FileTooLargeError(data.byteLength, this.maxBytes);
    }
    const ext = this.extOf(originalName);
    const rel = `${userId}/${fileId}${ext}`;
    const abs = this.resolveAbsolute(rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, data);
    return rel;
  }

  async read(relPath: string): Promise<Buffer> {
    return fs.readFile(this.resolveAbsolute(relPath));
  }

  async delete(relPath: string): Promise<void> {
    try {
      await fs.unlink(this.resolveAbsolute(relPath));
    } catch (e: unknown) {
      if ((e as NodeJS.ErrnoException)?.code !== "ENOENT") throw e;
    }
  }

  async exists(relPath: string): Promise<boolean> {
    try {
      await fs.access(this.resolveAbsolute(relPath));
      return true;
    } catch (e: unknown) {
      if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return false;
      throw e;
    }
  }

  resolveAbsolute(relPath: string): string {
    const rootResolved = path.resolve(this.root);
    const abs = path.resolve(rootResolved, relPath);
    // 防 path traversal:解析后必须仍在 root 下
    if (abs !== rootResolved && !abs.startsWith(rootResolved + path.sep)) {
      throw new Error(`path traversal detected: ${relPath}`);
    }
    return abs;
  }
}

/** 默认单例工厂——按需读 env(避免模块加载即固化) */
export function getStorage(): Storage {
  return new LocalDiskStorage(process.env.UPLOAD_DIR ?? "./uploads");
}
