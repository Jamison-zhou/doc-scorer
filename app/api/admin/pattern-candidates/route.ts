/**
 * GET /api/admin/pattern-candidates —— 候选模式列表
 *
 * 鉴权:requireAdmin
 *
 * Query:
 *   status=pending|promoted|rejected   单值过滤,默认全集
 *
 * 排序:reuse_count desc(出现频次高的先看),limit 100
 *
 * 返回:
 *   {
 *     items: Array<{
 *       id, name, topic, reuse_count, industries (string[] | null),
 *       status, source_files_count, created_at, promoted_to (StandardModule.id | null)
 *     }>
 *   }
 */

import { NextResponse, type NextRequest } from "next/server";
import { Prisma, type PatternStatus } from "@/lib/generated/prisma";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

const VALID_STATUS = new Set<string>(["pending", "promoted", "rejected"]);

export async function GET(req: NextRequest): Promise<Response> {
  const a = await requirePermission("module:standards");
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const statusParam = url.searchParams.get("status");

  const where: Prisma.PatternCandidateWhereInput = {};
  if (statusParam && VALID_STATUS.has(statusParam)) {
    where.status = statusParam as PatternStatus;
  }

  const rows = await db.patternCandidate.findMany({
    where,
    orderBy: { reuse_count: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      topic: true,
      reuse_count: true,
      industries: true,
      status: true,
      source_files: true,
      created_at: true,
      promoted_to: true,
    },
  });

  const items = rows.map((r) => ({
    id: r.id,
    name: r.name,
    topic: r.topic,
    reuse_count: r.reuse_count,
    industries: r.industries as string[] | null,
    status: r.status,
    source_files_count: Array.isArray(r.source_files) ? (r.source_files as unknown[]).length : 0,
    created_at: r.created_at.toISOString(),
    promoted_to: r.promoted_to,
  }));

  return NextResponse.json({ items });
}
