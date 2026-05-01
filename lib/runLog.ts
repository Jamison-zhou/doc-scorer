/**
 * 运行日志系统：每次评分请求落一份 JSON 文件到 logs/runs/，
 * 记录全链路：输入 → 给 AI 的 prompt → AI 原始输出 → 解析路径 → 前端拿到的结果。
 *
 * 主要场景：同一个文档在不同时刻 / 不同用户处给出不同结果时，方便对账定位非确定性来源。
 */

import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  statSync,
} from "fs";
import { join } from "path";
import { randomBytes, createHash } from "crypto";

const LOG_DIR = join(process.cwd(), "logs", "runs");

export interface RunLog {
  id: string;
  timestamp: string; // ISO 8601
  durationMs: number;
  file: { name: string; size: number; mime: string };
  doc: {
    length: number; // 解析出的纯文本字符数
    clipped: boolean; // 是否因模型 context 不够被截断
    clippedLength: number; // 实际送给 AI 的字符数
  };
  ai: {
    model: string;
    contextWindow: number;
    temperature: number;
    maxTokens: number;
    finishReason: string | null;
    usage: unknown; // OpenAI usage 对象（promptTokens / completionTokens / total）
    durationMs: number;
  };
  prompts: {
    systemHash: string; // SHA-256 前 12 位，用来对比 prompt 是否变过
    system: string; // 完整 system prompt
    user: string; // 完整 user message（含文档内容）
  };
  rawResponse: string; // AI 原始响应文本（未做任何处理）
  parseStrategy: "direct" | "salvaged" | "failed"; // JSON 解析路径
  result: unknown; // 最终返回给前端的 result 对象
  error: string | null; // 错误信息（若有）
}

export interface RunLogSummary {
  id: string;
  timestamp: string;
  fileName: string;
  fileSize: number;
  docLength: number;
  model: string;
  durationMs: number;
  totalScore?: number;
  grade?: string;
  parseStrategy: RunLog["parseStrategy"];
  error?: string;
  /* ---- audit_table 监控字段（spec §9.3）---- */
  audit_row_count?: number;      // 实际 audit_table 行数
  audit_fail_count?: number;     // verdict==fail 行数
  audit_incomplete?: boolean;    // 是否走了降级路径
}

export function makeRunId(): string {
  // 文件系统友好的时间戳前缀 + 6 位随机后缀
  const ts = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
  const rand = randomBytes(3).toString("hex");
  return `${ts}_${rand}`;
}

export function hashPrompt(s: string): string {
  return createHash("sha256").update(s).digest("hex").slice(0, 12);
}

export function writeRunLog(log: RunLog): void {
  try {
    if (!existsSync(LOG_DIR)) mkdirSync(LOG_DIR, { recursive: true });
    const path = join(LOG_DIR, `${log.id}.json`);
    writeFileSync(path, JSON.stringify(log, null, 2), "utf-8");
  } catch (err) {
    // 日志写入失败不能让主流程崩溃
    console.error("[runLog] 写入失败:", err instanceof Error ? err.message : err);
  }
}

export function listRunLogs(): RunLogSummary[] {
  if (!existsSync(LOG_DIR)) return [];
  let files: string[];
  try {
    files = readdirSync(LOG_DIR).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  // 按文件名（=时间戳）逆序，最新的在前
  files.sort().reverse();

  const out: RunLogSummary[] = [];
  for (const f of files) {
    try {
      const raw = readFileSync(join(LOG_DIR, f), "utf-8");
      const log = JSON.parse(raw) as RunLog;
      const r = log.result as {
        scoring?: { total_score?: number; grade?: string };
        audit_table?: Array<{ verdict?: string }>;
        meta?: { audit_incomplete?: boolean };
      } | null;
      const audit = Array.isArray(r?.audit_table) ? r.audit_table : undefined;
      const auditRowCount = audit?.length;
      const auditFailCount = audit?.filter(e => e.verdict === "fail").length;
      out.push({
        id: log.id,
        timestamp: log.timestamp,
        fileName: log.file?.name ?? "",
        fileSize: log.file?.size ?? 0,
        docLength: log.doc?.length ?? 0,
        model: log.ai?.model ?? "",
        durationMs: log.durationMs ?? 0,
        totalScore: r?.scoring?.total_score,
        grade: r?.scoring?.grade,
        parseStrategy: log.parseStrategy,
        error: log.error ?? undefined,
        audit_row_count: auditRowCount,
        audit_fail_count: auditFailCount,
        audit_incomplete: r?.meta?.audit_incomplete,
      });
    } catch {
      // 跳过损坏文件
    }
  }
  return out;
}

export function readRunLog(id: string): RunLog | null {
  // 防 path traversal：id 只能是 [a-zA-Z0-9_-]+
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return null;
  const path = join(LOG_DIR, `${id}.json`);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return null;
  }
}

export function logDirSize(): { count: number; bytes: number } {
  if (!existsSync(LOG_DIR)) return { count: 0, bytes: 0 };
  try {
    const files = readdirSync(LOG_DIR).filter((f) => f.endsWith(".json"));
    let bytes = 0;
    for (const f of files) {
      bytes += statSync(join(LOG_DIR, f)).size;
    }
    return { count: files.length, bytes };
  } catch {
    return { count: 0, bytes: 0 };
  }
}
