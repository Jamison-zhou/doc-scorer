/**
 * POST /api/admin/maintenance — admin 维护操作
 * Body: { action: "gc_files" | "purge_traces" | "purge_login_attempts", days?: number }
 *
 * 不可逆,所有操作 console.warn + 返回 affected 行数。
 */

import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/platform/db";
import { purgeOldTraces } from "@/lib/platform/maintenance/purgeOldTraces";
import { requirePermission } from "@/lib/platform/permissions";
import {
  buildAffectedBody,
  buildConfirmRequiredBody,
  buildInvalidInputBody,
  buildMaintenanceCandidatesBody,
  buildMaintenanceLogLine,
  getCutoffDate,
  getMaintenanceOperator,
  getOrphanSolutionIds,
  parseMaintenanceBody,
} from "./maintenanceRouteModel";

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:maintenance_purge");
  if (!a.ok) return a.response;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(buildInvalidInputBody(), { status: 400 });
  }
  const parsed = parseMaintenanceBody(body);
  if (!parsed.success) {
    return NextResponse.json(buildInvalidInputBody(parsed.error.issues[0]?.message), { status: 400 });
  }
  const { action, days, confirm } = parsed.data;
  const cutoff = getCutoffDate(days);
  const operator = getMaintenanceOperator(a.session.user);

  // 二次确认:破坏性操作必须带 confirm=true 避免误删
  if (!confirm) {
    return NextResponse.json(buildConfirmRequiredBody(action, cutoff), { status: 400 });
  }

  console.warn(buildMaintenanceLogLine(action, cutoff, operator));

  if (action === "gc_files") {
    const r = await db.uploadedFile.updateMany({
      where: { deleted_at: null, uploaded_at: { lt: cutoff } },
      data: { deleted_at: new Date() },
    });
    return NextResponse.json(buildAffectedBody(r.count));
  }
  if (action === "gc_orphan_solutions") {
    const orphans = await db.solution.findMany({
      where: { case: null },
      select: { id: true },
    });
    const ids = getOrphanSolutionIds(orphans);
    if (ids.length === 0) return NextResponse.json(buildAffectedBody(0));
    await db.solution.deleteMany({ where: { id: { in: ids } } });
    return NextResponse.json(buildAffectedBody(ids.length));
  }
  if (action === "purge_traces") {
    const count = await purgeOldTraces(days);
    return NextResponse.json(buildAffectedBody(count));
  }
  if (action === "purge_login_attempts") {
    const r = await db.loginAttempt.deleteMany({
      where: { attemptedAt: { lt: cutoff } },
    });
    return NextResponse.json(buildAffectedBody(r.count));
  }
  return NextResponse.json({ error: "UNKNOWN_ACTION" }, { status: 400 });
}

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:maintenance");
  if (!a.ok) return a.response;

  const since30 = getCutoffDate(30);
  const [filesOld, tracesOld, loginsOld, solOrphan] = await Promise.all([
    db.uploadedFile.count({ where: { deleted_at: null, uploaded_at: { lt: since30 } } }),
    db.lLMCallTrace.count({ where: { called_at: { lt: since30 } } }),
    db.loginAttempt.count({ where: { attemptedAt: { lt: since30 } } }),
    db.solution.count({ where: { case: null } }),
  ]);

  return NextResponse.json(buildMaintenanceCandidatesBody(filesOld, tracesOld, loginsOld, solOrphan));
}
