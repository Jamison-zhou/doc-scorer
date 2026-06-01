export const sidebarCountsCacheHeaders = { "Cache-Control": "private, max-age=60" };

export interface SidebarCountsRawRow {
  users: bigint | number | null;
  runs: bigint | number | null;
  cases_draft: bigint | number | null;
}

export interface SidebarCountsBody {
  users: number;
  runs: number;
  casesDraft: number;
}

export function getSidebarCountsSince(days: number, now = Date.now()): Date {
  return new Date(now - days * 86_400_000);
}

export function getSidebarCountsFallbackBody(): SidebarCountsBody {
  return { users: 0, runs: 0, casesDraft: 0 };
}

export function buildSidebarCountsBody(row: SidebarCountsRawRow | null | undefined): SidebarCountsBody {
  if (!row) return getSidebarCountsFallbackBody();

  return {
    users: Number(row.users ?? 0n),
    runs: Number(row.runs ?? 0n),
    casesDraft: Number(row.cases_draft ?? 0n),
  };
}
