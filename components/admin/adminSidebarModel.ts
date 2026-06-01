export interface AdminSidebarCounts {
  users: number;
  runs: number;
  casesDraft: number;
}

export interface AdminSidebarItemLike {
  permission?: string;
}

export interface AdminSidebarGroupLike<T extends AdminSidebarItemLike> {
  group: string;
  items: T[];
}

export interface AdminHealthResponse {
  ok?: boolean;
  db?: string;
  queue?: { active?: number; pending?: number } | null;
}

export function formatAdminSidebarCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function isAdminSidebarItemActive(pathname: string, href?: string): boolean {
  if (!href) return false;
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(href + "/");
}

export function canShowAdminSidebarItem(role: string | undefined, permissions: string[], permission?: string): boolean {
  return role === "admin" || !permission || permissions.includes(permission);
}

export function filterAdminSidebarGroups<T extends AdminSidebarItemLike>(
  groups: AdminSidebarGroupLike<T>[],
  permissions: string[],
  role?: string,
): AdminSidebarGroupLike<T>[] {
  return groups
    .map((grp) => ({
      ...grp,
      items: grp.items.filter((it) => canShowAdminSidebarItem(role, permissions, it.permission)),
    }))
    .filter((grp) => grp.items.length > 0);
}

export function getAdminSidebarCounts(data: AdminSidebarCounts | undefined): {
  loaded: boolean;
  counts: AdminSidebarCounts;
} {
  return {
    loaded: data != null,
    counts: data ?? { users: 0, runs: 0, casesDraft: 0 },
  };
}

export function getAdminSystemStatusView(data: AdminHealthResponse): { label: string; dotColor: string } {
  if (data.db !== "ok") return { label: "数据库离线", dotColor: "var(--high)" };
  const busy = data.queue != null && ((data.queue.active ?? 0) > 0 || (data.queue.pending ?? 0) > 0);
  if (busy) return { label: "检测中", dotColor: "var(--warn)" };
  if (data.ok) return { label: "服务正常", dotColor: "var(--ok)" };
  return { label: "服务异常", dotColor: "var(--high)" };
}
