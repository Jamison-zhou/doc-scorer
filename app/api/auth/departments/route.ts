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
import { checkRateLimit } from "@/lib/platform/rateLimitMiddleware";
import * as model from "./departmentsRouteModel";

export async function GET(req: Request): Promise<Response> {
  const ip = model.getDepartmentsClientIp(req.headers.get("x-forwarded-for"));
  const rl = checkRateLimit({ key: model.getDepartmentsRateLimitKey(ip), max: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      model.buildDepartmentsRateLimitBody(),
      { status: 429, headers: model.buildDepartmentsRateLimitHeaders(rl.resetMs) },
    );
  }

  const rows = await db.employeeRoster.findMany(model.buildDepartmentsQuery());
  return NextResponse.json(
    model.buildDepartmentsBody(rows),
    { status: 200, headers: model.buildDepartmentsNoStoreHeaders() },
  );
}
