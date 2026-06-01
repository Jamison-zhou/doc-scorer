/**
 * GET /api/admin/sidebar-counts —— sidebar 角标 (users / 30d runs / draft cases)
 *
 * AdminSidebar 用 SWR 拉,layout 不阻塞;改成 client lazy 之后页面瞬间出。
 * cache 60s 即可 (角标精度不敏感)。
 *
 * 合并为 1 条 raw SQL, 1 次 DB roundtrip 代替原 3 次 Promise.all count。
 */

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import {
  buildSidebarCountsBody,
  getSidebarCountsFallbackBody,
  getSidebarCountsSince,
  sidebarCountsCacheHeaders,
} from "./sidebarCountsRouteModel";

export const revalidate = 60;

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:overview");
  if (!a.ok) return a.response;

  try {
    const since = getSidebarCountsSince(30);
    const result = await db.$queryRaw<
      Array<{ users: bigint; runs: bigint; cases_draft: bigint }>
    >`
      SELECT
        (SELECT COUNT(*) FROM "User" WHERE is_active = true)                              AS users,
        (SELECT COUNT(*) FROM "DetectionRun" WHERE started_at >= ${since})               AS runs,
        (SELECT COUNT(*) FROM "ProjectCase" WHERE outcome = 'draft')                     AS cases_draft
    `;
    return NextResponse.json(
      buildSidebarCountsBody(result[0]),
      { headers: sidebarCountsCacheHeaders },
    );
  } catch {
    // DB 挂了时返回全 0 fallback,不让 sidebar 崩
    return NextResponse.json(
      getSidebarCountsFallbackBody(),
      { headers: sidebarCountsCacheHeaders },
    );
  }
}
