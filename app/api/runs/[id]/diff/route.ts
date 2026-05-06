/**
 * GET /api/runs/[id]/diff —— 跟同 file_id 上一次 completed run 对比 issue 增减
 *
 * 鉴权:owner 或 admin。
 * 找不到上一次 completed → 200 + { has_previous: false }
 * 找到 → 200 + { has_previous: true, previous: {id, completed_at}, diff }
 */

import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { diffIssues, flattenReport } from "@/lib/domain/runs/diff";
import type { DetectionReport } from "@/lib/domain/types";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const { id } = await ctx.params;

  const run = await db.detectionRun.findUnique({
    where: { id },
    select: {
      id: true,
      user_id: true,
      file_id: true,
      status: true,
      detection_report: true,
      completed_at: true,
    },
  });
  if (!run) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const isOwner = run.user_id === session.user.id;
  const isAdmin = session.user.role === "admin";
  if (!isOwner && !isAdmin) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  if (run.status !== "completed" || !run.detection_report) {
    return NextResponse.json({ error: "CURRENT_NOT_COMPLETED" }, { status: 400 });
  }

  // 找同 file_id 早于当前 run 的最后一次 completed
  // S3: 加 user_id 过滤，防止跨用户数据访问
  const previous = await db.detectionRun.findFirst({
    where: {
      file_id: run.file_id,
      user_id: run.user_id,
      status: "completed",
      detection_report: { not: undefined },
      completed_at: { lt: run.completed_at ?? undefined, not: null },
      id: { not: run.id },
    },
    orderBy: { completed_at: "desc" },
    select: { id: true, completed_at: true, detection_report: true },
  });

  if (!previous || !previous.detection_report) {
    return NextResponse.json({ has_previous: false });
  }

  const currentReport = run.detection_report as unknown as DetectionReport;
  const previousReport = previous.detection_report as unknown as DetectionReport;
  const diff = diffIssues(flattenReport(currentReport), flattenReport(previousReport));

  return NextResponse.json({
    has_previous: true,
    previous: {
      id: previous.id,
      completed_at: previous.completed_at?.toISOString() ?? null,
    },
    diff,
  });
}
