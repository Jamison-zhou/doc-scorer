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
import * as diffModel from "./runDiffRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(diffModel.buildRunDiffUnauthorizedBody(), { status: 401 });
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
  if (!run) return NextResponse.json(diffModel.buildRunDiffNotFoundBody(), { status: 404 });

  if (!diffModel.canAccessRunDiff(run, session.user)) {
    return NextResponse.json(diffModel.buildRunDiffForbiddenBody(), { status: 403 });
  }

  const blocker = diffModel.getRunDiffCurrentBlocker(run);
  if (blocker) {
    return NextResponse.json(blocker.body, { status: blocker.status });
  }

  // 找同 file_id 早于当前 run 的最后一次 completed
  // S3: 加 user_id 过滤，防止跨用户数据访问
  const previous = await db.detectionRun.findFirst({
    where: diffModel.buildRunDiffPreviousWhere(run),
    orderBy: { completed_at: "desc" },
    select: { id: true, completed_at: true, detection_report: true },
  });

  if (!previous || !previous.detection_report) {
    return NextResponse.json(diffModel.buildRunDiffNoPreviousBody());
  }

  const currentReport = run.detection_report as unknown as DetectionReport;
  const previousReport = previous.detection_report as unknown as DetectionReport;
  const diff = diffIssues(flattenReport(currentReport), flattenReport(previousReport));

  return NextResponse.json(diffModel.buildRunDiffResponseBody(previous, diff));
}
