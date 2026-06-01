export interface CasesMineQuery {
  limit: number;
  cursorDate: Date | null;
}

export interface CasesMineRow {
  id: string;
  title: string;
  outcome: string;
  solution_id: string | null;
  created_at: Date;
  requirement_run_id: string | null;
}

export function buildCasesMineUnauthorizedBody() {
  return { error: "UNAUTHORIZED" };
}

export function buildCasesMineCacheHeaders() {
  return { "Cache-Control": "no-store" };
}

export function parseCasesMineQuery(url: URL): CasesMineQuery {
  const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "20", 10);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 20;
  const cursorParam = url.searchParams.get("cursor");

  if (!cursorParam) {
    return { limit, cursorDate: null };
  }

  const cursorDate = new Date(cursorParam);
  return {
    limit,
    cursorDate: Number.isNaN(cursorDate.getTime()) ? null : cursorDate,
  };
}

export function buildCasesMineWhere(userId: string, cursorDate: Date | null) {
  return {
    requirement_run: { user_id: userId },
    ...(cursorDate ? { created_at: { lt: cursorDate } } : {}),
  };
}

export function buildCasesMineTake(limit: number) {
  return limit + 1;
}

export function buildCasesMineResponseBody(cases: CasesMineRow[], limit: number) {
  const hasMore = cases.length > limit;
  const items = hasMore ? cases.slice(0, limit) : cases;
  const nextCursor = hasMore ? items[items.length - 1].created_at.toISOString() : undefined;

  return {
    items: items.map((c) => ({
      caseId: c.id,
      runId: c.requirement_run_id,
      title: c.title,
      outcome: c.outcome,
      hasSolution: c.solution_id !== null,
      createdAt: c.created_at.toISOString(),
    })),
    hasMore,
    ...(nextCursor ? { nextCursor } : {}),
  };
}
