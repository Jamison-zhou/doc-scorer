/**
 * GET /api/admin/runlogs — 运行日志列表 (服务端分页 + 筛选)
 *
 * query: page, pageSize, status, user, q, dateFrom, dateTo
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  parseRunlogsListParams,
  buildRunlogsWhere,
  countRunlogsByStatus,
} from "@/lib/platform/runlogsQuery";
import { serializeRunlogRow } from "./runlogsRouteModel";

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:runlogs");
  if (!a.ok) return a.response;

  const params = parseRunlogsListParams(new URL(req.url));
  const baseWhere = buildRunlogsWhere(params, { includeStatus: false });
  const where = buildRunlogsWhere(params);
  const skip = (params.page - 1) * params.pageSize;

  const [items, total, counts] = await Promise.all([
    db.detectionRun.findMany({
      where,
      orderBy: { started_at: "desc" },
      skip,
      take: params.pageSize,
      include: {
        user: { select: { id: true, name: true, email: true } },
        file: { select: { filename: true } },
      },
    }),
    db.detectionRun.count({ where }),
    countRunlogsByStatus(baseWhere, (args) => db.detectionRun.count(args)),
  ]);

  return NextResponse.json({
    items: items.map(serializeRunlogRow),
    page: params.page,
    pageSize: params.pageSize,
    total,
    counts,
  });
}
