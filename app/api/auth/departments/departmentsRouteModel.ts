import type { Prisma } from "@/lib/generated/prisma";

export interface DepartmentRow {
  department: string;
}

export function getDepartmentsClientIp(rawForwardedFor: string | null): string {
  return rawForwardedFor?.split(",")[0]?.trim() || "unknown";
}

export function getDepartmentsRateLimitKey(ip: string): string {
  return `departments:${ip}`;
}

export function buildDepartmentsRateLimitBody() {
  return { error: "RATE_LIMITED", message: "请求过于频繁，请稍后再试" };
}

export function buildDepartmentsRateLimitHeaders(resetMs: number) {
  return { "Retry-After": String(Math.ceil(resetMs / 1000)) };
}

export function buildDepartmentsQuery() {
  return {
    where: { is_active: true },
    distinct: ["department"],
    select: { department: true },
    orderBy: { department: "asc" },
  } satisfies Prisma.EmployeeRosterFindManyArgs;
}

export function buildDepartmentsNoStoreHeaders() {
  return { "Cache-Control": "no-store" };
}

export function buildDepartmentsBody(rows: DepartmentRow[]) {
  return { departments: rows.map((row) => row.department) };
}
