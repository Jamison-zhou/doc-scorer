/**
 * GET /api/admin/regions — 大区列表
 *
 * 从 EmployeeRoster.department 取首段(第一个 '-' 前的部分)作为大区名称。
 * 例: "销售部-华东大区-华东技术" → "销售部"
 *
 * 鉴权: requirePermission("module:overview") — 任何能进 admin 的角色都拥有此权限。
 */

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";

export const revalidate = 300; // 5 分钟缓存,大区列表变化不频繁

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:overview");
  if (!a.ok) return a.response;

  try {
    const rows = await db.$queryRaw<{ region: string }[]>`
      SELECT DISTINCT split_part(department, '-', 1) AS region
        FROM "EmployeeRoster"
       WHERE is_active = true
       ORDER BY region
    `;

    return NextResponse.json(
      { regions: rows.map((r) => r.region).filter(Boolean) },
      { headers: { "Cache-Control": "private, max-age=300" } },
    );
  } catch {
    return NextResponse.json(
      { regions: [] },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  }
}
