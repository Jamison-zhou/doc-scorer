/**
 * POST /api/runs/[id]/rerun —— 用同一个 file 重新跑一次检测
 *
 * 流程:
 *   1. 鉴权:owner 或 admin
 *   2. 验证 source run 存在 + 拿 file_id
 *   3. 验证 file 仍存在 (未硬删) — file.deleted_at 不限制 (业务端"删除"是软删,
 *      历史数据仍可 rerun);但 file 物理文件需在 storage
 *   4. 创建新 DetectionRun (status=queued, 复用 file_id + user_id)
 *   5. 入队 ensureQueue().enqueue({ runId, userId, fileId })
 *   6. 返回 { newRunId } 给前端跳转
 *
 * Note:不读 file 内容,不重新做 storage.save — 复用原 file_id 即可。
 */

import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { ensureQueue } from "@/lib/platform/queueBootstrap";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const { id } = await ctx.params;

  const source = await db.detectionRun.findUnique({
    where: { id },
    select: { id: true, user_id: true, file_id: true },
  });
  if (!source) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const isOwner = source.user_id === session.user.id;
  const isAdmin = session.user.role === "admin";
  if (!isOwner && !isAdmin) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  // 验证 file 还在 (软删的也 OK,只验证记录存在)
  const file = await db.uploadedFile.findUnique({
    where: { id: source.file_id },
    select: { id: true },
  });
  if (!file) {
    return NextResponse.json({ error: "FILE_GONE", message: "原文件已不存在,无法 rerun" }, { status: 410 });
  }

  // S2: 配额检查 — rerun 同样消耗日配额
  const quota = await checkUserDailyQuota(source.user_id);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        error: "QUOTA_EXCEEDED",
        message: "今日检测配额已用完",
        used: quota.used,
        limit: quota.limit,
        resetAt: quota.resetAt.toISOString(),
      },
      { status: 429 },
    );
  }

  // 创建新 run
  const newRun = await db.detectionRun.create({
    data: {
      user_id: source.user_id,
      file_id: source.file_id,
      status: "queued",
    },
    select: { id: true },
  });

  // 入队
  try {
    const queue = ensureQueue();
    await queue.enqueue({
      runId: newRun.id,
      userId: source.user_id,
      fileId: source.file_id,
    });
  } catch (e) {
    console.error("[rerun] enqueue failed", { runId: newRun.id, error: e });
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "服务异常,请稍后重试",
        newRunId: newRun.id,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, newRunId: newRun.id });
}
