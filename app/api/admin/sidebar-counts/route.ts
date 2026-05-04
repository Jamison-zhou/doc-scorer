/**
 * GET /api/admin/sidebar-counts —— sidebar 角标 (users / 30d runs)
 *
 * AdminSidebar 用 SWR 拉,layout 不阻塞;改成 client lazy 之后页面瞬间出。
 * cache 60s 即可 (角标精度不敏感)。
 */

import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

export const revalidate = 60;

export async function GET(): Promise<Response> {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [users, runs, casesDraft] = await Promise.all([
    db.user.count({ where: { is_active: true } }),
    db.detectionRun.count({ where: { started_at: { gte: since } } }),
    db.projectCase.count({ where: { outcome: "draft" } }),
  ]);
  return NextResponse.json({ users, runs, casesDraft }, {
    headers: { "Cache-Control": "private, max-age=60" },
  });
}
