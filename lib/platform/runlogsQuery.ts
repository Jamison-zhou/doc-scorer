import type { Prisma } from "@/lib/generated/prisma";
import { DetectionStatus } from "@/lib/generated/prisma";

const STATUS_VALUES = new Set<string>(Object.values(DetectionStatus));

export interface RunlogsListParams {
  page: number;
  pageSize: number;
  status: string;
  userId: string;
  q: string;
  dateFrom: string | null;
  dateTo: string | null;
}

export function parseRunlogsListParams(url: URL): RunlogsListParams {
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(
    50,
    Math.max(10, parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20),
  );
  return {
    page,
    pageSize,
    status: url.searchParams.get("status") ?? "all",
    userId: url.searchParams.get("user") ?? "all",
    q: url.searchParams.get("q")?.trim() ?? "",
    dateFrom: url.searchParams.get("dateFrom"),
    dateTo: url.searchParams.get("dateTo"),
  };
}

export function buildRunlogsWhere(
  params: Pick<RunlogsListParams, "status" | "userId" | "q" | "dateFrom" | "dateTo">,
  opts?: { includeStatus?: boolean },
): Prisma.DetectionRunWhereInput {
  const includeStatus = opts?.includeStatus !== false;
  const where: Prisma.DetectionRunWhereInput = {};
  if (params.userId !== "all") where.user_id = params.userId;
  if (params.dateFrom || params.dateTo) {
    where.started_at = {};
    if (params.dateFrom) where.started_at.gte = new Date(params.dateFrom);
    if (params.dateTo) {
      const end = new Date(params.dateTo);
      end.setHours(23, 59, 59, 999);
      where.started_at.lte = end;
    }
  }
  if (params.q) {
    where.OR = [
      { file: { filename: { contains: params.q, mode: "insensitive" } } },
      { user: { name: { contains: params.q, mode: "insensitive" } } },
      { id: { contains: params.q } },
    ];
  }
  if (includeStatus && params.status !== "all" && STATUS_VALUES.has(params.status)) {
    where.status = params.status as DetectionStatus;
  }
  return where;
}

export type RunlogsStatusCounts = {
  all: number;
  completed: number;
  running: number;
  queued: number;
  failed: number;
};

export async function countRunlogsByStatus(
  baseWhere: Prisma.DetectionRunWhereInput,
  count: (args: { where: Prisma.DetectionRunWhereInput }) => Promise<number>,
): Promise<RunlogsStatusCounts> {
  const [all, completed, running, queued, failed] = await Promise.all([
    count({ where: baseWhere }),
    count({ where: { ...baseWhere, status: "completed" } }),
    count({ where: { ...baseWhere, status: "running" } }),
    count({ where: { ...baseWhere, status: "queued" } }),
    count({ where: { ...baseWhere, status: "failed" } }),
  ]);
  return { all, completed, running, queued, failed };
}
