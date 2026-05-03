/**
 * GET /api/auth/departments —— 列出花名册中所有 distinct 部门(P4 W2 register 用)
 *
 * 公开访问(register 页未登录可调)。返回所有 active 花名册的 distinct 部门列表,
 * 按字母顺序排序。
 *
 * 响应:{ departments: string[] }
 */

import { NextResponse } from "next/server";
import { db } from "@/lib/platform/db";

export async function GET(): Promise<Response> {
  const rows = await db.employeeRoster.findMany({
    where: { is_active: true },
    distinct: ["department"],
    select: { department: true },
    orderBy: { department: "asc" },
  });
  return NextResponse.json(
    { departments: rows.map((r) => r.department) },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
