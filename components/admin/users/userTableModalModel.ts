import type { ImportResult, Role } from "./userTableTypes";

export interface AddUserPayloadInput {
  name: string;
  email: string;
  role: Role;
  quota: number | null;
}

export interface AddUserPayload {
  name: string;
  email: string;
  role: Role;
  daily_quota: number | null;
}

export type AddUserPayloadResult =
  | { ok: true; payload: AddUserPayload }
  | { ok: false; error: string };

export function getDefaultQuotaForRole(role: Role): number | null {
  return role === "presales" ? 20 : null;
}

export function buildAddUserPayload(input: AddUserPayloadInput): AddUserPayloadResult {
  const name = input.name.trim();
  const email = input.email.trim();

  if (!name || !email.includes("@")) {
    return { ok: false, error: "请填写有效的姓名和邮箱" };
  }

  return {
    ok: true,
    payload: {
      email,
      name,
      role: input.role,
      daily_quota: input.quota,
    },
  };
}

export function formatCsvFileSize(sizeBytes: number): string {
  return `${(sizeBytes / 1024).toFixed(1)} KB`;
}

export function getVisibleImportErrors(result: ImportResult, limit = 20): {
  visibleErrors: ImportResult["errors"];
  remainingCount: number;
} {
  return {
    visibleErrors: result.errors.slice(0, limit),
    remainingCount: Math.max(result.errors.length - limit, 0),
  };
}
