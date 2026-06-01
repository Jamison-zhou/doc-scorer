import type { Prisma } from "@/lib/generated/prisma";
import type { CaseCreateInput, CaseListQuery } from "@/lib/domain/cases/schemas";

export interface CaseListQueryInput {
  outcome?: string[];
  hasSolution?: string;
  search?: string;
  showArchived?: string;
  standardModuleId?: string;
  page?: string;
  pageSize?: string;
}

export interface CaseCreateRunRef {
  id: string;
  cases: Array<{ id: string }>;
}

export interface CaseCreateRunBlocker {
  status: 404 | 409;
  body: {
    error: "RUN_NOT_FOUND" | "RUN_ALREADY_LINKED";
    message?: string;
  };
}

export function buildCaseListQueryInput(url: URL): CaseListQueryInput {
  const outcome = url.searchParams.getAll("outcome");

  return {
    outcome: outcome.length > 0 ? outcome : undefined,
    hasSolution: url.searchParams.get("hasSolution") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
    showArchived: url.searchParams.get("showArchived") ?? undefined,
    standardModuleId: url.searchParams.get("standardModuleId") ?? undefined,
    page: url.searchParams.get("page") ?? undefined,
    pageSize: url.searchParams.get("pageSize") ?? undefined,
  };
}

export function buildCaseListWhere(query: CaseListQuery): Prisma.ProjectCaseWhereInput {
  const where: Prisma.ProjectCaseWhereInput = {};

  if (query.outcome && query.outcome.length > 0) {
    where.outcome = { in: query.outcome };
  }

  if (query.hasSolution === "true") {
    where.solution_id = { not: null };
  } else if (query.hasSolution === "false") {
    where.solution_id = null;
  }

  if (query.standardModuleId) {
    where.standard_module_id = query.standardModuleId;
  }

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: "insensitive" } },
      { client_name: { contains: query.search, mode: "insensitive" } },
      { requirement_theme: { contains: query.search, mode: "insensitive" } },
    ];
  }

  if (query.showArchived !== "true") {
    where.archived_at = null;
  }

  return where;
}

export function buildCaseListPagination(query: Pick<CaseListQuery, "page" | "pageSize">) {
  return {
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
  };
}

export function shouldCountArchivedCases(query: Pick<CaseListQuery, "showArchived">): boolean {
  return query.showArchived !== "true";
}

export function buildArchivedCaseWhere(where: Prisma.ProjectCaseWhereInput): Prisma.ProjectCaseWhereInput {
  return { ...where, archived_at: { not: null } };
}

export function buildCaseListResponse<TItem>({
  items,
  query,
  total,
  archivedTotal,
}: {
  items: TItem[];
  query: Pick<CaseListQuery, "page" | "pageSize">;
  total: number;
  archivedTotal: number;
}) {
  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    total,
    archivedTotal,
  };
}

export function getCaseCreateRunBlocker(run: CaseCreateRunRef | null): CaseCreateRunBlocker | null {
  if (!run) {
    return { status: 404, body: { error: "RUN_NOT_FOUND" } };
  }

  const linkedCase = run.cases[0] ?? null;
  if (linkedCase) {
    return {
      status: 409,
      body: { error: "RUN_ALREADY_LINKED", message: `该 run 已绑定 case ${linkedCase.id}` },
    };
  }

  return null;
}

export function buildManualSolutionCreateData(input: CaseCreateInput, userId: string) {
  if (!input.solution_text) return null;

  return {
    user_id: userId,
    title: `${input.title} · 方案`,
    body: input.solution_text,
    source: "manual" as const,
  };
}

export function buildManualCaseCreateData(input: CaseCreateInput, solutionId: string | undefined) {
  return {
    title: input.title,
    requirement_run_id: input.requirement_run_id,
    manual_requirement: input.manual_requirement,
    client_name: input.client_name,
    solution_id: solutionId,
    source: "manual" as const,
    outcome: "draft" as const,
  };
}
