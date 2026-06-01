import type { Prisma } from "@/lib/generated/prisma";

export interface StandardModuleListRow {
  id: string;
  name: string;
  version: string;
  description: string | null;
  is_active: boolean;
  promoted_at: Date;
  promoted_by: string | null;
  usage_count: number;
  last_used_at: Date | null;
  owner: { id: string; name: string | null } | null;
  candidate: { topic: string | null } | null;
}

export function parseStandardModuleActiveParam(activeParam: string | null): boolean | null {
  if (activeParam === "true") return true;
  if (activeParam === "false") return false;
  return null;
}

export function buildStandardModulesWhere(activeParam: string | null): Prisma.StandardModuleWhereInput {
  const active = parseStandardModuleActiveParam(activeParam);
  return active === null ? {} : { is_active: active };
}

export function buildStandardModulesListQuery(where: Prisma.StandardModuleWhereInput) {
  return {
    where,
    orderBy: { usage_count: "desc" },
    select: {
      id: true,
      name: true,
      version: true,
      description: true,
      is_active: true,
      promoted_at: true,
      promoted_by: true,
      usage_count: true,
      last_used_at: true,
      owner: { select: { id: true, name: true } },
      candidate: { select: { topic: true } },
    },
  } satisfies Prisma.StandardModuleFindManyArgs;
}

export function mapStandardModuleRow(row: StandardModuleListRow) {
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    description: row.description,
    is_active: row.is_active,
    promoted_at: row.promoted_at.toISOString(),
    promoted_by: row.promoted_by,
    candidate_topic: row.candidate?.topic ?? null,
    usage_count: row.usage_count,
    last_used_at: row.last_used_at?.toISOString() ?? null,
    owner_name: row.owner?.name ?? null,
  };
}

export function buildStandardModulesListBody(rows: StandardModuleListRow[]) {
  return { items: rows.map(mapStandardModuleRow) };
}
