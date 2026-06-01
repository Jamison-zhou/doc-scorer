import type { Prisma } from "@/lib/generated/prisma";
import {
  historyRunSelect,
  mapRunToHistoryRun,
  type RawDetectionRun,
} from "@/lib/platform/historyMapper";

export interface HistoryInvalidInputBody {
  error: "INVALID_INPUT";
  message: string;
}

export type HistoryLimitParseResult =
  | { ok: true; limit: number }
  | { ok: false; status: 400; body: HistoryInvalidInputBody };

export function buildHistoryInvalidLimitBody(): HistoryInvalidInputBody {
  return { error: "INVALID_INPUT", message: "limit 必须是正整数" };
}

export function parseHistoryLimitParam(rawLimit: string | null): HistoryLimitParseResult {
  if (rawLimit === null || rawLimit === "") {
    return { ok: true, limit: 100 };
  }

  const n = Number.parseInt(rawLimit, 10);
  if (!Number.isFinite(n) || n < 1) {
    return { ok: false, status: 400, body: buildHistoryInvalidLimitBody() };
  }

  return { ok: true, limit: Math.min(n, 100) };
}

export function buildHistoryQuery(userId: string, limit: number) {
  return {
    where: { user_id: userId, file: { deleted_at: null } },
    orderBy: { file: { uploaded_at: "desc" } },
    take: limit,
    select: historyRunSelect,
  } satisfies Prisma.DetectionRunFindManyArgs;
}

export function buildHistoryNoStoreHeaders() {
  return { "Cache-Control": "no-store" };
}

export function buildHistoryRunsBody(runs: RawDetectionRun[]) {
  return { runs: runs.map(mapRunToHistoryRun) };
}
