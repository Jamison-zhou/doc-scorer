/**
 * POST /api/admin/maintenance — admin 维护操作
 * Body: { action: "gc_files" | "purge_traces" | "purge_login_attempts", days?: number }
 *
 * 不可逆,所有操作 console.warn + 返回 affected 行数。
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { purgeOldTraces } from "@/lib/platform/maintenance/purgeOldTraces";

const schema = z.object({
  action: z.enum(["gc_files", "purge_traces", "purge_login_attempts", "gc_orphan_solutions"]),
  days: z.number().int().min(1).max(365).default(30),
  // 防误删:破坏性操作必须带 confirm: true,前端弹窗确认后才传
  confirm: z.boolean().optional(),
});

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:maintenance_purge");
  if (!a.ok) return a.response;
  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", message: parsed.error.issues[0]?.message }, { status: 400 });
  }
  const { action, days, confirm } = parsed.data;
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const operator = a.session.user.email ?? a.session.user.name ?? "admin";

  // 二次确认:破坏性操作 (purge_*) 必须带 confirm=true 避免误删
  // 软删 (gc_files / gc_orphan_solutions) 也加同样要求,因为同样不可逆
  if (!confirm) {
    return NextResponse.json(
      {
        error: "CONFIRM_REQUIRED",
        message: `破坏性操作需二次确认 (传 confirm: true)。action=${action} 将影响 ${cutoff.toISOString()} 之前的数据。`,
      },
      { status: 400 },
    );
  }

  console.warn(`[maintenance] CONFIRMED ${action} cutoff=${cutoff.toISOString()} by=${operator}`);

  if (action === "gc_files") {
    // 软删超过 days 天的 UploadedFile (deleted_at = now)
    // 注意:不动 storage 物理文件,仅打 deleted_at 标
    const r = await db.uploadedFile.updateMany({
      where: { deleted_at: null, uploaded_at: { lt: cutoff } },
      data: { deleted_at: new Date() },
    });
    return NextResponse.json({ ok: true, affected: r.count });
  }
  if (action === "gc_orphan_solutions") {
    // 删除孤儿 Solution (无 case 关联的)
    const orphans = await db.solution.findMany({
      where: { case: null },
      select: { id: true },
    });
    const ids = orphans.map((s) => s.id);
    if (ids.length === 0) return NextResponse.json({ ok: true, affected: 0 });
    await db.solution.deleteMany({ where: { id: { in: ids } } });
    return NextResponse.json({ ok: true, affected: ids.length });
  }
  if (action === "purge_traces") {
    // 清 days 天前的 LLMCallTrace (大表,占空间); 委托给 purgeOldTraces 纯函数
    const count = await purgeOldTraces(days);
    return NextResponse.json({ ok: true, affected: count });
  }
  if (action === "purge_login_attempts") {
    const r = await db.loginAttempt.deleteMany({
      where: { attemptedAt: { lt: cutoff } },
    });
    return NextResponse.json({ ok: true, affected: r.count });
  }
  return NextResponse.json({ error: "UNKNOWN_ACTION" }, { status: 400 });
}

export async function GET(): Promise<Response> {
  const a = await requirePermission("module:maintenance");
  if (!a.ok) return a.response;

  // 返当前可清理的统计 (用于页面展示)
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const [filesOld, tracesOld, loginsOld, solOrphan] = await Promise.all([
    db.uploadedFile.count({ where: { deleted_at: null, uploaded_at: { lt: since30 } } }),
    db.lLMCallTrace.count({ where: { called_at: { lt: since30 } } }),
    db.loginAttempt.count({ where: { attemptedAt: { lt: since30 } } }),
    db.solution.count({ where: { case: null } }),
  ]);

  return NextResponse.json({
    candidates: {
      files_older_than_30d: filesOld,
      traces_older_than_30d: tracesOld,
      login_attempts_older_than_30d: loginsOld,
      orphan_solutions: solOrphan,
    },
  });
}
