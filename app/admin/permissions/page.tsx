/**
 * /admin/permissions — 角色权限矩阵管理页 (Server Component)
 *
 * 鉴权: requirePermission("action:permission_manage")
 * 拉 GET /api/admin/permissions,把数据传给 PermissionMatrix (Client Component)。
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { requirePermission } from "@/lib/platform/permissions";
import { PermissionMatrix } from "@/components/admin/PermissionMatrix";
import type { Session } from "next-auth";
import type { Role } from "@/lib/generated/prisma";

export const dynamic = "force-dynamic";

interface MatrixData {
  roles: Role[];
  permissions: readonly string[];
  matrix: Record<string, Record<string, boolean>>;
  defaults: Record<string, Record<string, boolean>>;
}

export default async function AdminPermissionsPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");

  const a = await requirePermission("action:permission_manage");
  if (!a.ok) redirect("/admin");

  // 拉矩阵数据 (server-side fetch, 复用 DB 查询)
  const { db } = await import("@/lib/platform/db");
  const { ALL_PERMISSIONS, DEFAULT_PERMISSIONS } = await import(
    "@/lib/platform/permissions"
  );

  const ROLES: Role[] = [
    "admin",
    "director",
    "region_pm",
    "standards_pm",
    "product_new",
    "product",
    "presales",
  ];

  const rows = await db.rolePermission.findMany({
    select: { role: true, permission: true },
  });

  const matrix: Record<string, Record<string, boolean>> = {};
  for (const role of ROLES) {
    matrix[role] = {};
    for (const perm of ALL_PERMISSIONS) {
      matrix[role][perm] = false;
    }
  }
  for (const row of rows) {
    if (matrix[row.role]) {
      matrix[row.role][row.permission] = true;
    }
  }

  const defaults: Record<string, Record<string, boolean>> = {};
  for (const role of ROLES) {
    defaults[role] = {};
    const defaultPerms = DEFAULT_PERMISSIONS[role] ?? [];
    for (const perm of ALL_PERMISSIONS) {
      defaults[role][perm] = defaultPerms.includes(perm as never);
    }
  }

  const data: MatrixData = {
    roles: ROLES,
    permissions: ALL_PERMISSIONS,
    matrix,
    defaults,
  };

  const currentUserRole = (session.user as { role?: Role }).role ?? "admin";

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">角色权限管理</h1>
          <p className="page-sub">
            编辑各角色的模块入口与操作权限。改动保存后即时生效(缓存 5 分钟内刷新)。
          </p>
        </div>
      </div>
      <PermissionMatrix data={data} currentUserRole={currentUserRole} />
    </div>
  );
}
