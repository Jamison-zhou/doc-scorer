/**
 * GET  /api/admin/permissions — 返回当前权限矩阵
 * PATCH /api/admin/permissions — 接受 diff 保存改动
 *
 * 鉴权: requirePermission("action:permission_manage")
 *
 * GET 返回:
 *   { roles, permissions: ALL_PERMISSIONS, matrix, defaults }
 *   matrix[role][perm] = true | false
 *
 * PATCH body:
 *   { changes: Array<{ role, permission, action: "grant" | "revoke" }> }
 *
 *   防自杀: 拒绝当前 admin 取消自己的 action:permission_manage。
 *   事务内: INSERT/DELETE RolePermission + INSERT RolePermissionAuditLog
 *   最后: 清空 _permissionCache。
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  requirePermission,
  ALL_PERMISSIONS,
  DEFAULT_PERMISSIONS,
  _clearPermissionCache,
} from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import type { Role } from "@/lib/generated/prisma";

// 矩阵只暴露 4 个活跃角色 (legacy region_pm/standards_pm/product_new/product 已合并到 pm)
const ROLES: Role[] = [
  "admin",
  "director",
  "pm",
  "presales",
];

// ----------------------------------------------------------------
// GET
// ----------------------------------------------------------------
export async function GET(): Promise<Response> {
  const a = await requirePermission("action:permission_manage");
  if (!a.ok) return a.response;

  // 拉所有 RolePermission 行
  const rows = await db.rolePermission.findMany({
    select: { role: true, permission: true },
  });

  // 构建矩阵: role → perm → true/false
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

  // 默认矩阵 (boolean 化)
  const defaults: Record<string, Record<string, boolean>> = {};
  for (const role of ROLES) {
    defaults[role] = {};
    const defaultPerms = DEFAULT_PERMISSIONS[role] ?? [];
    for (const perm of ALL_PERMISSIONS) {
      defaults[role][perm] = defaultPerms.includes(perm as never);
    }
  }

  return NextResponse.json({
    roles: ROLES,
    permissions: ALL_PERMISSIONS,
    matrix,
    defaults,
  });
}

// ----------------------------------------------------------------
// PATCH
// ----------------------------------------------------------------
const changeSchema = z.object({
  role: z.enum([
    "admin",
    "director",
    "region_pm",
    "standards_pm",
    "product_new",
    "product",
    "presales",
  ] as const),
  permission: z.string().min(1),
  action: z.enum(["grant", "revoke"]),
});

const patchSchema = z.object({
  changes: z.array(changeSchema).min(1).max(500),
});

export async function PATCH(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:permission_manage");
  if (!a.ok) return a.response;

  // 取当前操作者 id
  const actorId = (a.session.user as { id?: string }).id ?? "";
  const actorRole = (a.session.user as { role?: Role }).role;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: "body must be JSON" },
      { status: 400 },
    );
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "INVALID_INPUT",
        message: parsed.error.issues[0]?.message ?? "validation failed",
      },
      { status: 400 },
    );
  }

  const { changes } = parsed.data;

  // 防自杀: 当前 admin 不能 revoke 自己的 action:permission_manage
  for (const c of changes) {
    if (
      c.role === actorRole &&
      c.permission === "action:permission_manage" &&
      c.action === "revoke"
    ) {
      return NextResponse.json(
        {
          error: "SELF_LOCKOUT",
          message:
            "禁止取消自己角色的 action:permission_manage 权限,防止锁死。",
        },
        { status: 400 },
      );
    }
  }

  const now = new Date();

  // 事务内执行所有 grant/revoke + 写 audit log
  await db.$transaction(async (tx) => {
    for (const c of changes) {
      if (c.action === "grant") {
        await tx.rolePermission.upsert({
          where: { role_permission: { role: c.role, permission: c.permission } },
          create: {
            role: c.role,
            permission: c.permission,
            granted_by: actorId,
            granted_at: now,
          },
          update: {
            granted_by: actorId,
            granted_at: now,
          },
        });
      } else {
        // revoke — 不存在时 deleteMany 静默忽略
        await tx.rolePermission.deleteMany({
          where: { role: c.role, permission: c.permission },
        });
      }
      await tx.rolePermissionAuditLog.create({
        data: {
          role: c.role,
          permission: c.permission,
          action: c.action,
          actor_id: actorId,
          at: now,
        },
      });
    }
  });

  // 清空进程内权限缓存,让下次 getRolePermissions 重查 DB
  _clearPermissionCache();

  return NextResponse.json({ ok: true, applied: changes.length });
}
