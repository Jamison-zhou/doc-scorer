export interface RosterRow {
  id: string;
  department: string;
  name: string;
  is_active: boolean;
  created_at: string;
  user: { id: string; email: string | null; name: string; last_login_at: string | null } | null;
}

export interface RosterResponse {
  items: RosterRow[];
}

export type RosterStatusFilter = "all" | "active" | "disabled" | "registered" | "unregistered";

export interface RosterCounts {
  total: number;
  active: number;
  registered: number;
}

export interface RosterKpi {
  k: string;
  v: string;
  unit: string;
  color: string;
}

export const PAGE_SIZE = 20;

export const ROSTER_STATUS_FILTERS: readonly (readonly [RosterStatusFilter, string])[] = [
  ["all", "全部"],
  ["active", "在职"],
  ["disabled", "停用"],
  ["registered", "已注册"],
  ["unregistered", "未注册"],
];

export function normalizeRosterSearch(search: string): string {
  return search.trim().toLowerCase();
}

export function buildRosterDepartments(rows: RosterRow[]): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    counts.set(row.department, (counts.get(row.department) ?? 0) + 1);
  }
  return Array.from(counts, ([name, count]) => ({ name, count })).sort((a, b) =>
    a.name.localeCompare(b.name, "zh-CN"),
  );
}

export function filterRosterRows(
  rows: RosterRow[],
  {
    statusFilter,
    deptFilter,
    searchDebounced,
  }: {
    statusFilter: RosterStatusFilter;
    deptFilter: string;
    searchDebounced: string;
  },
): RosterRow[] {
  return rows.filter((row) => {
    if (statusFilter === "active" && !row.is_active) return false;
    if (statusFilter === "disabled" && row.is_active) return false;
    if (statusFilter === "registered" && !row.user) return false;
    if (statusFilter === "unregistered" && row.user) return false;
    if (deptFilter !== "all" && row.department !== deptFilter) return false;
    if (searchDebounced) {
      const blob = `${row.department} ${row.name} ${row.user?.email ?? ""}`.toLowerCase();
      if (!blob.includes(searchDebounced)) return false;
    }
    return true;
  });
}

export function getRosterCounts(rows: RosterRow[]): RosterCounts {
  let active = 0;
  let registered = 0;
  for (const row of rows) {
    if (row.is_active) active++;
    if (row.user) registered++;
  }
  return { total: rows.length, active, registered };
}

export function buildRosterKpis(counts: RosterCounts): RosterKpi[] {
  return [
    { k: "总人数", v: String(counts.total), unit: "条", color: "var(--ink)" },
    { k: "在职", v: String(counts.active), unit: "个", color: "var(--sage)" },
    { k: "已注册账号", v: String(counts.registered), unit: "个", color: "var(--terra)" },
  ];
}

export function getRosterPagination(
  filteredRows: RosterRow[],
  page: number,
): { totalPages: number; safePage: number; pageItems: RosterRow[] } {
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pageItems = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  return { totalPages, safePage, pageItems };
}

export function parseRosterBatchRows(text: string): Array<{ department: string; name: string }> {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [department, name] = line.split(/[,\t]/).map((part) => part?.trim());
      return department && name ? { department, name } : null;
    })
    .filter((row): row is { department: string; name: string } => row !== null);
}
