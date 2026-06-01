/**
 * app/api/detect/[id]/download/route.ts — GET /api/detect/{id}/download
 *
 * 已完成 detection 的 JSON 文件下载。浏览器触发 Save As 对话框，用户拿到本地
 * 文件后可以离线翻阅 / 归档 / 二次比对。
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import {
  buildDownloadAttachmentHeaders,
  buildDownloadError,
  buildDownloadFilename,
  buildPrettyReportBody,
  canDownloadRun,
  getDownloadStatusBlocker,
} from "./downloadRouteModel";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: Request, ctx: RouteContext): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    const blocker = buildDownloadError("UNAUTHORIZED", "未登录");
    return NextResponse.json(blocker.body, { status: blocker.status, headers: blocker.headers });
  }

  const { id } = await ctx.params;
  const run = await db.detectionRun.findUnique({
    where: { id },
    include: { file: true },
  });

  if (!run) {
    const blocker = buildDownloadError("NOT_FOUND", "记录不存在");
    return NextResponse.json(blocker.body, { status: blocker.status, headers: blocker.headers });
  }

  if (!canDownloadRun({ userId: session.user.id, role: session.user.role }, { userId: run.user_id })) {
    const blocker = buildDownloadError("FORBIDDEN", "无权访问该记录");
    return NextResponse.json(blocker.body, { status: blocker.status, headers: blocker.headers });
  }

  const statusBlocker = getDownloadStatusBlocker(run.status);
  if (statusBlocker) {
    return NextResponse.json(statusBlocker.body, { status: statusBlocker.status, headers: statusBlocker.headers });
  }

  const body = buildPrettyReportBody(run.detection_report);
  const filename = buildDownloadFilename(run.id, run.completed_at);

  return new NextResponse(body, {
    status: 200,
    headers: buildDownloadAttachmentHeaders(filename),
  });
}
