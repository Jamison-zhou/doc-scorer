export type Role =
  | "presales"
  | "product"
  | "product_new"
  | "region_pm"
  | "standards_pm"
  | "pm"
  | "director"
  | "admin";

export interface UserRow {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  role: Role;
  avatar_url?: string | null;
  is_active: boolean;
  daily_quota: number | null;
  last_login_at: Date | string | null;
  created_at: Date | string;
  runs_30d?: number;
  last_run_at?: string | null;
}

export interface UsersResp {
  users: UserRow[];
}

export interface UserTableProps {
  initial: UserRow[];
  currentUserId: string;
}

export interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: { line: number; message: string }[];
}

export type RoleFilter = "all" | Role;
export type StatusFilter = "all" | "active" | "disabled";
