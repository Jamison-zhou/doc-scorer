import type { PatternStatus, Prisma } from "@/lib/generated/prisma";

const VALID_PATTERN_STATUSES = new Set<string>(["pending", "promoted", "rejected"]);

export interface PatternCandidateListRow {
  id: string;
  name: string;
  topic: string;
  reuse_count: number;
  industries: unknown;
  status: PatternStatus | string;
  source_files: unknown;
  created_at: Date;
  promoted_to: string | null;
}

export function parsePatternCandidateStatusParam(statusParam: string | null): PatternStatus | null {
  if (!statusParam || !VALID_PATTERN_STATUSES.has(statusParam)) return null;
  return statusParam as PatternStatus;
}

export function buildPatternCandidatesWhere(statusParam: string | null): Prisma.PatternCandidateWhereInput {
  const status = parsePatternCandidateStatusParam(statusParam);
  return status ? { status } : {};
}

export function buildPatternCandidatesListQuery(
  where: Prisma.PatternCandidateWhereInput,
): Prisma.PatternCandidateFindManyArgs {
  return {
    where,
    orderBy: { reuse_count: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      topic: true,
      reuse_count: true,
      industries: true,
      status: true,
      source_files: true,
      created_at: true,
      promoted_to: true,
    },
  };
}

export function mapPatternCandidateRow(row: PatternCandidateListRow) {
  return {
    id: row.id,
    name: row.name,
    topic: row.topic,
    reuse_count: row.reuse_count,
    industries: row.industries as string[] | null,
    status: row.status,
    source_files_count: Array.isArray(row.source_files) ? row.source_files.length : 0,
    created_at: row.created_at.toISOString(),
    promoted_to: row.promoted_to,
  };
}

export function buildPatternCandidatesListBody(rows: PatternCandidateListRow[]) {
  return { items: rows.map(mapPatternCandidateRow) };
}

