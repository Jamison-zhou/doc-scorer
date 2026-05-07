/**
 * /admin/roster — 注册花名册管理 (P5)
 * EmployeeRoster 是注册前预录的"部门 + 姓名"白名单,售前注册时校验匹配。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { RosterTable } from "@/components/admin/RosterTable";

export const dynamic = "force-dynamic";

export default async function AdminRosterPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:roster")) redirect("/");

  const items = await db.employeeRoster.findMany({
    orderBy: [{ department: "asc" }, { name: "asc" }],
    select: {
      id: true,
      department: true,
      name: true,
      is_active: true,
      created_at: true,
      user: { select: { id: true, email: true, name: true, last_login_at: true } },
    },
  });

  return (
    <RosterTable
      initial={items.map((r) => ({
        id: r.id,
        department: r.department,
        name: r.name,
        is_active: r.is_active,
        created_at: r.created_at.toISOString(),
        user: r.user
          ? {
              id: r.user.id,
              email: r.user.email,
              name: r.user.name,
              last_login_at: r.user.last_login_at?.toISOString() ?? null,
            }
          : null,
      }))}
    />
  );
}
