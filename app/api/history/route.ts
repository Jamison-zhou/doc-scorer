/**
 * GET /api/history —— 业务端"我的历史"列表 (用户专属)
 *
 * HistoryList client component 用 SWR 拉,删除后 mutate 重拉。
 * 过滤 file.deleted_at != null (软删的不显示)。
 *
 * Query: ?limit=10|100 (默认 100, max 100)
 */

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

export async function GET(req: Request): Promise<Response> {
  const a = await requireUser();
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? "100"), 100);

  const runs = await db.detectionRun.findMany({
    where: { user_id: a.session.user.id, file: { deleted_at: null } },
    orderBy: { file: { uploaded_at: "desc" } },
    take: limit,
    select: {
      id: true,
      status: true,
      detection_report: true,
      high_count: true,
      mid_count: true,
      low_count: true,
      total_issues: true,
      version_number: true,
      verification_report: true,
      adoption_rate: true,
      prev_run_id: true,
      force_full_review: true,
      score: true,
      grade: true,
      file: { select: { filename: true, uploaded_at: true } },
    },
  });

  const out = runs.map((r) => {
    const reportName =
      r.detection_report &&
      typeof r.detection_report === "object" &&
      !Array.isArray(r.detection_report)
        ? (r.detection_report as Record<string, unknown>).project_name
        : null;

    // 从 verification_report 提取统计字段,避免外传完整 JSON
    const ver =
      r.verification_report != null &&
      typeof r.verification_report === "object" &&
      !Array.isArray(r.verification_report)
        ? (r.verification_report as { resolvedCount?: number; issues?: unknown[] })
        : null;
    const verifyStats: { resolved: number; total: number } | null = ver
      ? { resolved: ver.resolvedCount ?? 0, total: ver.issues?.length ?? 0 }
      : null;

    return {
      runId: r.id,
      projectName: typeof reportName === "string" ? reportName : r.file.filename,
      status: r.status,
      uploadedAt: r.file.uploaded_at.toISOString(),
      severity:
        r.status === "completed"
          ? { high: r.high_count ?? 0, mid: r.mid_count ?? 0, low: r.low_count ?? 0 }
          : undefined,
      totalIssues: r.status === "completed" ? r.total_issues ?? 0 : undefined,
      versionNumber: r.version_number,
      mode: r.verification_report != null ? "verification" : "baseline",
      adoptionRate: r.adoption_rate ?? null,
      prevRunId: r.prev_run_id ?? null,
      forceFullReview: r.force_full_review,
      verifyStats,
      score: r.score ?? null,
      grade: r.grade ?? null,
    };
  });

  return NextResponse.json({ runs: out }, { headers: { "Cache-Control": "no-store" } });
}
