/**
 * GET /api/admin/standard-modules —— 已发布标准模块列表
 *
 * 鉴权:requireAdmin
 *
 * Query:
 *   active=true|false   过滤上架/下架(默认全集)
 *
 * 排序:promoted_at desc
 *
 * 返回:
 *   {
 *     items: Array<{
 *       id, name, version, description, is_active,
 *       promoted_at, promoted_by,
 *       candidate_topic (string | null)  // 来源 PatternCandidate.topic
 *     }>
 *   }
 */

import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@/lib/generated/prisma";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const activeParam = url.searchParams.get("active");
  const where: Prisma.StandardModuleWhereInput = {};
  if (activeParam === "true") where.is_active = true;
  else if (activeParam === "false") where.is_active = false;

  const rows = await db.standardModule.findMany({
    where,
    orderBy: { promoted_at: "desc" },
    select: {
      id: true,
      name: true,
      version: true,
      description: true,
      is_active: true,
      promoted_at: true,
      promoted_by: true,
      candidate: { select: { topic: true } },
    },
  });

  const items = rows.map((r) => ({
    id: r.id,
    name: r.name,
    version: r.version,
    description: r.description,
    is_active: r.is_active,
    promoted_at: r.promoted_at.toISOString(),
    promoted_by: r.promoted_by,
    candidate_topic: r.candidate?.topic ?? null,
  }));

  return NextResponse.json({ items });
}
