/**
 * POST /api/runs/[id]/rerun-baseline —— 重新全量评审某 run（escape hatch）
 *
 * 用途:
 *   用户做了大幅改写，验证模式可能漏掉新引入的回归。
 *   此接口创建一个 force_full_review=true 的新 run，
 *   复用同一个 file_id（不重新上传 docx），走 baseline pipeline。
 *
 * 流程:
 *   1. 鉴权: owner 或 admin
 *   2. 拉 source run，获取 file_id
 *   3. 验证 file 仍存在（软删也 OK）
 *   4. 创建新 DetectionRun:
 *      - prev_run_id = source run id（保持链条）
 *      - force_full_review = true（worker 遇到此标志走 baseline pipeline）
 *      - status = "queued"
 *      - file_id = source 的 file_id（共享原 docx）
 *   5. 入队
 *   6. 返回 { runId: <新 runId> }
 *
 * 错误处理参考 /api/runs/[id]/rerun/route.ts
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

  // 1. 拉 source run
  const source = await db.detectionRun.findUnique({
    where: { id },
    select: { id: true, user_id: true, file_id: true },
  });
  if (!source) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  // 2. 鉴权: owner 或 admin
  const isOwner = source.user_id === session.user.id;
  const isAdmin = (session.user as { role?: string }).role === "admin";
  if (!isOwner && !isAdmin) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  // 3. 验证 file 还在（记录存在即可，软删也 OK）
  const file = await db.uploadedFile.findUnique({
    where: { id: source.file_id },
    select: { id: true },
  });
  if (!file) {
    return NextResponse.json(
      { error: "FILE_GONE", message: "原文件已不存在，无法重新评审" },
      { status: 410 },
    );
  }

  // S2: 配额检查 — rerun-baseline 同样消耗日配额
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

  // 4. 创建新 run：复用 file_id，设 prev_run_id + force_full_review=true
  const newRun = await db.detectionRun.create({
    data: {
      user_id: source.user_id,
      file_id: source.file_id,
      status: "queued",
      prev_run_id: source.id,      // 保持修订链
      force_full_review: true,     // 强制走 baseline pipeline
    },
    select: { id: true },
  });

  // 5. 入队
  try {
    const queue = ensureQueue();
    await queue.enqueue({
      runId: newRun.id,
      userId: source.user_id,
      fileId: source.file_id,
    });
  } catch (e) {
    console.error("[rerun-baseline] enqueue failed", { runId: newRun.id, error: e });
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "服务异常，请稍后重试",
        runId: newRun.id,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ runId: newRun.id });
}
