import type { Role } from "./users/userTableTypes";

export type UserDetailPatch = {
  name?: string;
  daily_quota?: number | null;
  is_active?: boolean;
};

const ROLE_LABEL: Record<Role, string> = {
  admin: "管理员",
  director: "总监",
  pm: "PM",
  product: "PM",
  product_new: "PM",
  region_pm: "PM",
  standards_pm: "PM",
  presales: "售前",
};

export function getUserDetailRoleLabel(role: Role): string {
  return ROLE_LABEL[role];
}

export function getUserDetailContact(user: { email: string | null; phone: string | null }): string {
  return user.email ?? user.phone ?? "(无)";
}

export function formatUserDetailDate(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

export function buildUserDetailNamePatch(value: string, currentName: string): UserDetailPatch | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === currentName) return null;
  return { name: trimmed };
}

export function buildUserDetailQuotaPatch(value: number | null, currentQuota: number | null): UserDetailPatch | null {
  if (value === null || value === currentQuota || !Number.isFinite(value)) return null;
  return { daily_quota: value };
}

export function buildUserDetailDeleteConfirmMessage(user: { name: string; email: string | null }): string {
  return `确定停用 ${user.name} (${user.email}) ?\n用户将无法登录,数据保留。`;
}

export function parseUserDetailResetPassword(body: { initial_password?: unknown }): string | null {
  return typeof body.initial_password === "string" ? body.initial_password : null;
}
