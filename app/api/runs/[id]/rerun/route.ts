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
import * as rerunModel from "../runRerunRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(rerunModel.buildRerunUnauthorizedBody(), { status: 401 });
  }
  const { id } = await ctx.params;

  const source = await db.detectionRun.findUnique({
    where: { id },
    select: { id: true, user_id: true, file_id: true },
  });
  if (!source) return NextResponse.json(rerunModel.buildRerunNotFoundBody(), { status: 404 });

  if (!rerunModel.canAccessRunRerun(source, session.user)) {
    return NextResponse.json(rerunModel.buildRerunForbiddenBody(), { status: 403 });
  }

  // 验证 file 还在 (软删的也 OK,只验证记录存在)
  const file = await db.uploadedFile.findUnique({
    where: { id: source.file_id },
    select: { id: true },
  });
  if (!file) {
    return NextResponse.json(rerunModel.buildRerunFileGoneBody("rerun"), { status: 410 });
  }

  // S2: 配额检查 — rerun 同样消耗日配额
  const quota = await checkUserDailyQuota(source.user_id);
  if (!quota.allowed) {
    return NextResponse.json(
      rerunModel.buildRerunQuotaExceededBody(quota),
      { status: 429 },
    );
  }

  // 创建新 run
  const newRun = await db.detectionRun.create({
    data: rerunModel.buildRerunCreateData(source, "rerun"),
    select: { id: true },
  });

  // 入队
  try {
    const queue = ensureQueue();
    await queue.enqueue(rerunModel.buildRerunQueuePayload(newRun.id, source));
  } catch (e) {
    console.error("[rerun] enqueue failed", { runId: newRun.id, error: e });
    return NextResponse.json(
      rerunModel.buildRerunEnqueueErrorBody("rerun", newRun.id),
      { status: 500 },
    );
  }

  return NextResponse.json(rerunModel.buildRerunSuccessBody("rerun", newRun.id));
}
