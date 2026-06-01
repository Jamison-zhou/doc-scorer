/**
 * historyMapper —— 将 Prisma detectionRun 行映射为 HistoryRun 形态
 *
 * SSR (page.tsx / history/page.tsx) 和 API (api/history/route.ts) 共用，
 * 确保两条路径输出一致，避免 hydration 抖动。
 */

import type { HistoryRun } from "@/app/historyListModel";

/** Prisma select 必须包含这些字段，才能传给 mapRunToHistoryRun */
export interface RawDetectionRun {
  id: string;
  status: string;
  project_name: string | null; // R1: 独立列，避免拉整份 detection_report JSON
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  total_issues: number | null;
  version_number: number | null;
  verification_report: unknown;
  adoption_rate: number | null;
  prev_run_id: string | null;
  force_full_review: boolean;
  score: number | null;
  grade: string | null;
  file: { filename: string; uploaded_at: Date };
}

/** Prisma select 片段 —— 在 findMany 里 spread 使用 */
export const historyRunSelect = {
  id: true,
  status: true,
  project_name: true, // R1: 独立列，避免列表查询拉整份 detection_report JSON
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
} as const;

export function mapRunToHistoryRun(r: RawDetectionRun): HistoryRun {
  // R1: project_name 直接从独立列读，不再解析 detection_report JSON

  // verification_report 折成轻量 verifyStats，不外传完整 JSON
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
    projectName: r.project_name ?? r.file.filename,
    status: r.status as HistoryRun["status"],
    uploadedAt: r.file.uploaded_at.toISOString(),
    severity:
      r.status === "completed"
        ? { high: r.high_count ?? 0, mid: r.mid_count ?? 0, low: r.low_count ?? 0 }
        : undefined,
    totalIssues: r.status === "completed" ? (r.total_issues ?? 0) : undefined,
    versionNumber: r.version_number ?? undefined,
    mode: r.verification_report != null ? "verification" : "baseline",
    adoptionRate: r.adoption_rate ?? null,
    prevRunId: r.prev_run_id ?? null,
    forceFullReview: r.force_full_review,
    verifyStats,
    score: r.score ?? null,
    grade: r.grade ?? null,
  };
}
