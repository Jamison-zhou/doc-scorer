/**
 * app/api/health/route.ts
 *
 * 健康检查端点（审查报告 🟡 #9）
 * ================================
 *
 * GET  — 完整检查：DB ping + 队列状态 + LLM 是否已配置
 *         供 Uptime Kuma / docker healthcheck / nginx upstream probe 使用
 * HEAD — 轻量检查：仅 SELECT 1 ping DB，快速返回 200（不带 body）
 *         供高频心跳或负载均衡探针使用
 *
 * 不需要鉴权：middleware.ts 的 PUBLIC_PATHS 已加白名单。
 */

import { NextResponse } from "next/server";
import { db } from "@/lib/platform/db";

/**
 * 尝试 SELECT 1，返回 "ok" 或错误信息字符串。
 * 永不抛——健康检查端点本身必须总是能返回 HTTP 响应。
 */
async function pingDb(): Promise<string> {
  try {
    await db.$queryRaw`SELECT 1`;
    return "ok";
  } catch (e) {
    return `error: ${(e as Error)?.message ?? String(e)}`;
  }
}

/**
 * 获取当前队列快照。
 * 若队列尚未初始化（进程刚起尚未收到首请求），返回 null。
 */
function getQueueSnapshot(): { size: number; active: number; pending: number } | null {
  try {
    // 懒加载：避免在边缘 runtime 或未初始化时 import 失败
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getDetectionQueue } = require("@/lib/platform/queue") as typeof import("@/lib/platform/queue");
    const q = getDetectionQueue(); // 不传 handler → 若未初始化直接抛
    return {
      size: q.size(),
      active: q.activeCount(),
      pending: q.pendingCount(),
    };
  } catch {
    // 队列未初始化（bootstrapDetectionQueue 还没跑）
    return null;
  }
}

/**
 * GET /api/health — 完整健康检查
 */
export async function GET() {
  const dbStatus = await pingDb();
  const queue = getQueueSnapshot();
  const llmConfigured = Boolean(
    process.env.XIAOMI_API_KEY || process.env.MOONSHOT_API_KEY,
  );

  const ok = dbStatus === "ok";
  const status = ok ? 200 : 503;

  return NextResponse.json(
    {
      ok,
      db: dbStatus,
      queue,
      llmConfigured,
    },
    { status },
  );
}

/**
 * HEAD /api/health — 轻量心跳（仅 DB ping，无 body）
 */
export async function HEAD() {
  const dbStatus = await pingDb();
  const ok = dbStatus === "ok";
  return new Response(null, { status: ok ? 200 : 503 });
}
