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
import * as rerunModel from "../runRerunRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(rerunModel.buildRerunUnauthorizedBody(), { status: 401 });
  }

  const { id } = await ctx.params;

  // 1. 拉 source run
  const source = await db.detectionRun.findUnique({
    where: { id },
    select: { id: true, user_id: true, file_id: true },
  });
  if (!source) {
    return NextResponse.json(rerunModel.buildRerunNotFoundBody(), { status: 404 });
  }

  // 2. 鉴权: owner 或 admin
  if (!rerunModel.canAccessRunRerun(source, session.user)) {
    return NextResponse.json(rerunModel.buildRerunForbiddenBody(), { status: 403 });
  }

  // 3. 验证 file 还在（记录存在即可，软删也 OK）
  const file = await db.uploadedFile.findUnique({
    where: { id: source.file_id },
    select: { id: true },
  });
  if (!file) {
    return NextResponse.json(
      rerunModel.buildRerunFileGoneBody("baseline"),
      { status: 410 },
    );
  }

  // S2: 配额检查 — rerun-baseline 同样消耗日配额
  const quota = await checkUserDailyQuota(source.user_id);
  if (!quota.allowed) {
    return NextResponse.json(
      rerunModel.buildRerunQuotaExceededBody(quota),
      { status: 429 },
    );
  }

  // 4. 创建新 run：复用 file_id，设 prev_run_id + force_full_review=true
  const newRun = await db.detectionRun.create({
    data: rerunModel.buildRerunCreateData(source, "baseline"),
    select: { id: true },
  });

  // 5. 入队
  try {
    const queue = ensureQueue();
    await queue.enqueue(rerunModel.buildRerunQueuePayload(newRun.id, source));
  } catch (e) {
    console.error("[rerun-baseline] enqueue failed", { runId: newRun.id, error: e });
    return NextResponse.json(
      rerunModel.buildRerunEnqueueErrorBody("baseline", newRun.id),
      { status: 500 },
    );
  }

  return NextResponse.json(rerunModel.buildRerunSuccessBody("baseline", newRun.id));
}
