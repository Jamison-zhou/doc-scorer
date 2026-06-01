import type { Prisma } from "@/lib/generated/prisma";

export const CASE_EXPORT_MAX = 5000;

export interface CaseExportQueryInput {
  outcomes?: string[];
  industry?: string;
  hasSolution?: string;
  search?: string;
}

export interface CaseExportRow {
  id: string;
  title: string;
  client_name: string | null;
  industry_tag: string | null;
  outcome: string;
  outcome_note: string | null;
  source: string;
  created_at: Date;
  updated_at: Date;
  solution_id: string | null;
  requirement_run_id: string | null;
  reviewer: { name: string; email: string | null } | null;
}

export function buildCaseExportQueryInput(url: URL): CaseExportQueryInput {
  const outcomes = url.searchParams.getAll("outcome");

  return {
    outcomes: outcomes.length > 0 ? outcomes : undefined,
    industry: url.searchParams.get("industry") ?? undefined,
    hasSolution: url.searchParams.get("hasSolution") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
  };
}

export function buildCaseExportWhere(input: CaseExportQueryInput): Prisma.ProjectCaseWhereInput {
  const where: Prisma.ProjectCaseWhereInput = {};

  if (input.outcomes && input.outcomes.length > 0) {
    where.outcome = { in: input.outcomes as Array<"draft" | "standard" | "custom" | "failed"> };
  }
  if (input.industry) {
    where.industry_tag = { contains: input.industry, mode: "insensitive" };
  }
  if (input.hasSolution === "true") {
    where.solution_id = { not: null };
  } else if (input.hasSolution === "false") {
    where.solution_id = null;
  }
  if (input.search) {
    where.OR = [
      { title: { contains: input.search, mode: "insensitive" } },
      { client_name: { contains: input.search, mode: "insensitive" } },
      { industry_tag: { contains: input.search, mode: "insensitive" } },
    ];
  }

  return where;
}

export function csvEscapeCaseExportValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function formatCaseExportReviewer(reviewer: CaseExportRow["reviewer"]): string {
  return reviewer ? reviewer.name + (reviewer.email ? `<${reviewer.email}>` : "") : "";
}

export function buildCasesCsv(items: CaseExportRow[]): string {
  const headers = [
    "id", "title", "client_name", "industry_tag", "outcome", "outcome_note",
    "source", "created_at", "updated_at", "has_solution", "has_run", "reviewer",
  ];
  const lines = [headers.join(",")];
  for (const r of items) {
    lines.push([
      r.id, r.title, r.client_name, r.industry_tag, r.outcome, r.outcome_note,
      r.source, r.created_at.toISOString(), r.updated_at.toISOString(),
      r.solution_id ? "yes" : "no", r.requirement_run_id ? "yes" : "no",
      formatCaseExportReviewer(r.reviewer),
    ].map(csvEscapeCaseExportValue).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}

export function buildCaseExportHeaders(now = new Date()): Record<string, string> {
  return {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="cases-${now.toISOString().slice(0, 10)}.csv"`,
  };
}
