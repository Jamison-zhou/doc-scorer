import type { Role, RoleFilter, StatusFilter, UserRow } from "./userTableTypes";

export type UserCounts = Record<string, number> & {
  all: number;
  active: number;
  disabled: number;
};

export function countUsers(users: UserRow[]): UserCounts {
  const counts: UserCounts = {
    all: users.length,
    admin: 0,
    director: 0,
    pm: 0,
    product: 0,
    product_new: 0,
    region_pm: 0,
    standards_pm: 0,
    presales: 0,
    active: 0,
    disabled: 0,
  };
  users.forEach((user) => {
    counts[user.role] = (counts[user.role] ?? 0) + 1;
    if (user.is_active) counts.active += 1;
    else counts.disabled += 1;
  });
  return counts;
}

export function filterUsers(
  users: UserRow[],
  filters: { roleFilter: RoleFilter; statusFilter: StatusFilter; query: string },
): UserRow[] {
  const query = filters.query.trim().toLowerCase();
  return users.filter((user) => {
    if (filters.roleFilter !== "all" && user.role !== filters.roleFilter) return false;
    if (filters.statusFilter === "active" && !user.is_active) return false;
    if (filters.statusFilter === "disabled" && user.is_active) return false;
    if (query) {
      const inName = user.name.toLowerCase().includes(query);
      const inEmail = (user.email ?? "").toLowerCase().includes(query);
      if (!inName && !inEmail) return false;
    }
    return true;
  });
}

export function normalizeRoleForSelect(role: Role): "admin" | "director" | "pm" | "presales" {
  if (
    role === "product" ||
    role === "product_new" ||
    role === "region_pm" ||
    role === "standards_pm"
  ) {
    return "pm";
  }
  return role;
}

export function formatRelative(when: Date | string, nowMs = Date.now()): string {
  const date = typeof when === "string" ? new Date(when) : when;
  const diff = (nowMs - date.getTime()) / 1000;
  if (diff < 60) return "刚刚";
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;

  const today = new Date(nowMs);
  const isToday = date.toDateString() === today.toDateString();
  const yesterday = new Date(today.getTime() - 86400000);
  const isYesterday = date.toDateString() === yesterday.toDateString();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");

  if (isToday) return `今天 ${hh}:${mm}`;
  if (isYesterday) return `昨天 ${hh}:${mm}`;
  if (diff < 30 * 86400) return `${Math.floor(diff / 86400)} 天前`;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
