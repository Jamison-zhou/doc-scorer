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

export const revalidate = 60;

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:overview");
  if (!a.ok) return a.response;

  try {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const result = await db.$queryRaw<
      Array<{ users: bigint; runs: bigint; cases_draft: bigint }>
    >`
      SELECT
        (SELECT COUNT(*) FROM "User" WHERE is_active = true)                              AS users,
        (SELECT COUNT(*) FROM "DetectionRun" WHERE started_at >= ${since})               AS runs,
        (SELECT COUNT(*) FROM "ProjectCase" WHERE outcome = 'draft')                     AS cases_draft
    `;
    const row = result[0];
    return NextResponse.json(
      {
        users: Number(row?.users ?? 0n),
        runs: Number(row?.runs ?? 0n),
        casesDraft: Number(row?.cases_draft ?? 0n),
      },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  } catch {
    // DB 挂了时返回全 0 fallback,不让 sidebar 崩
    return NextResponse.json(
      { users: 0, runs: 0, casesDraft: 0 },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  }
}
