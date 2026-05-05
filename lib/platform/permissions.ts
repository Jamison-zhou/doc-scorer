/**
 * RBAC 权限系统 - 服务端核心
 * ============================
 *
 * 角色定位:
 *   - 定义所有 permission key 常量(module:* 和 action:*)
 *   - 提供默认权限矩阵(各 role 的预设)
 *   - 提供 getUserPermissions() 查 DB(带短 TTL 缓存)
 *   - 提供 requirePermission(key) helper 给 admin route 用
 *   - 提供 hasPermission(session, key) 给 SSR page / sidebar 用
 *
 * 设计要点:
 *   1. 权限 key 用字符串(不用 enum)便于扩展. 新增模块时只需加 key + UI + DB.
 *   2. 默认矩阵在 seed 时写入 RolePermission, admin 可在 /admin/permissions 调整.
 *   3. permission 列表缓存到 JWT 减少 DB 查询(权限变更 1 小时内生效).
 *   4. requirePermission 返回跟 requireAdmin 同款 discriminated union.
 */

import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { auth } from "./auth";
import { db } from "./db";
import type { Role } from "@/lib/generated/prisma";

// =================================================================== //
// Permission key 常量
// =================================================================== //

/** 模块入口权限 — 控制 sidebar 显隐 + page route 准入 */
export const MODULE_PERMISSIONS = {
  overview: "module:overview", // 业务总览
  region: "module:region", // 大区运营 (R2)
  standards: "module:standards", // 标准模块管理 (R3)
  ops: "module:ops", // 系统运维 (R5)
  cases: "module:cases", // 项目案例库
  runlogs: "module:runlogs", // 运行日志
  samples: "module:samples", // 样本与回归
  roster: "module:roster", // 员工花名册
  users: "module:users", // 用户管理
  llm: "module:llm", // AI 配置
  snapshots: "module:snapshots", // 配置快照
  usage: "module:usage", // 用量统计
  maintenance: "module:maintenance", // 数据维护
} as const;

/** 操作权限 — 控制能改 / 能删 / 能导出 */
export const ACTION_PERMISSIONS = {
  user_create: "action:user_create",
  user_delete: "action:user_delete",
  user_reset_password: "action:user_reset_password",
  llm_edit: "action:llm_edit",
  llm_test: "action:llm_test",
  case_export: "action:case_export",
  runlog_export: "action:runlog_export",
  maintenance_purge: "action:maintenance_purge",
  permission_manage: "action:permission_manage", // /admin/permissions 自身保护
} as const;

export const ALL_PERMISSIONS = [
  ...Object.values(MODULE_PERMISSIONS),
  ...Object.values(ACTION_PERMISSIONS),
] as const;

export type PermissionKey = (typeof ALL_PERMISSIONS)[number];

// =================================================================== //
// 默认权限矩阵 (seed 时写入,admin 可调)
// =================================================================== //

/**
 * 默认权限矩阵.
 * 当前活跃角色: admin / director / pm / presales
 * legacy 角色 (region_pm / standards_pm / product_new / product) 已合并到 pm,
 * 但保留默认值以便万一有旧数据仍然 graceful 工作.
 */
export const DEFAULT_PERMISSIONS: Record<Role, PermissionKey[]> = {
  presales: [],

  // R5 admin: 全部
  admin: ALL_PERMISSIONS as unknown as PermissionKey[],

  // R1 director: 只读全局视图 + 导出
  director: [
    "module:overview",
    "module:region",
    "module:standards",
    "module:cases",
    "module:usage",
    "action:case_export",
  ],

  // PM (合并 region_pm + standards_pm + product_new + product 并集)
  // 业务总览 / 大区 / 标准模块 / 案例 / 运行日志 / 样本 / 用量 + 案例和日志导出
  pm: [
    "module:overview",
    "module:region",
    "module:standards",
    "module:cases",
    "module:runlogs",
    "module:samples",
    "module:usage",
    "action:case_export",
    "action:runlog_export",
  ],

  // ───── legacy 角色 (向后兼容,迁移脚本已把所有用户改成 pm,这里保留默认值兜底) ─────
  region_pm: [
    "module:overview",
    "module:region",
    "module:cases",
    "module:runlogs",
    "action:case_export",
    "action:runlog_export",
  ],
  standards_pm: [
    "module:overview",
    "module:standards",
    "module:cases",
    "module:samples",
  ],
  product_new: [
    "module:cases",
  ],
  product: [
    "module:overview",
    "module:region",
    "module:standards",
    "module:cases",
    "module:runlogs",
    "module:usage",
    "action:case_export",
  ],
};

// =================================================================== //
// 查询 / 校验
// =================================================================== //

/**
 * 进程内权限缓存:role → permissions[].
 * 5 分钟 TTL.权限变更后用户最多等 5 分钟生效;着急可让用户重登.
 */
const _permissionCache = new Map<Role, { perms: Set<string>; at: number }>();
const PERM_CACHE_TTL_MS = 5 * 60 * 1000;

export function _clearPermissionCache(): void {
  _permissionCache.clear();
}

/**
 * 取指定 role 的权限集合.先查缓存,miss 查 DB.
 * 出错时(DB 挂了)回落到 DEFAULT_PERMISSIONS,保证关键路径不挂.
 */
export async function getRolePermissions(role: Role): Promise<Set<string>> {
  const cached = _permissionCache.get(role);
  if (cached && Date.now() - cached.at < PERM_CACHE_TTL_MS) {
    return cached.perms;
  }
  try {
    const rows = await db.rolePermission.findMany({
      where: { role },
      select: { permission: true },
    });
    const perms = new Set(rows.map((r) => r.permission));
    _permissionCache.set(role, { perms, at: Date.now() });
    return perms;
  } catch (e) {
    console.error("[permissions] DB query failed, fallback to defaults:", e);
    return new Set(DEFAULT_PERMISSIONS[role] ?? []);
  }
}

/**
 * 同步检查(给 SSR / 客户端 session 用).
 * 需要先把 permissions 注入 session 里.
 */
export function hasPermission(
  session: Session | null,
  key: PermissionKey | string,
): boolean {
  if (!session?.user) return false;
  const perms = (session.user as { permissions?: string[] }).permissions;
  if (!perms || !Array.isArray(perms)) return false;
  return perms.includes(key);
}

// =================================================================== //
// route guard helper
// =================================================================== //

export type AuthOk = { ok: true; session: Session };
export type AuthFail = { ok: false; response: NextResponse };

/**
 * 路由守卫:必须登录 + 必须有指定 permission.
 *
 * 用法:
 *   const a = await requirePermission("module:llm");
 *   if (!a.ok) return a.response;
 *   // ... a.session 可用
 */
export async function requirePermission(
  key: PermissionKey | string,
): Promise<AuthOk | AuthFail> {
  const session = (await auth()) as Session | null;
  if (!session?.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "UNAUTHORIZED", message: "未登录" },
        { status: 401 },
      ),
    };
  }
  const role = (session.user as { role?: Role }).role;
  if (!role) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "FORBIDDEN", message: "无角色信息" },
        { status: 403 },
      ),
    };
  }
  // admin role 永远有所有权限 (兜底,避免 legacy session 拒绝)
  if (role === "admin") return { ok: true, session };
  const perms = await getRolePermissions(role);
  if (!perms.has(key)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "FORBIDDEN", message: `缺少权限: ${key}` },
        { status: 403 },
      ),
    };
  }
  return { ok: true, session };
}

/**
 * 多权限校验(任一即可).
 */
export async function requireAnyPermission(
  keys: (PermissionKey | string)[],
): Promise<AuthOk | AuthFail> {
  const session = (await auth()) as Session | null;
  if (!session?.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "UNAUTHORIZED", message: "未登录" },
        { status: 401 },
      ),
    };
  }
  const role = (session.user as { role?: Role }).role;
  if (!role) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "FORBIDDEN", message: "无角色信息" },
        { status: 403 },
      ),
    };
  }
  const perms = await getRolePermissions(role);
  if (!keys.some((k) => perms.has(k))) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "FORBIDDEN", message: `缺少权限(任一): ${keys.join(" | ")}` },
        { status: 403 },
      ),
    };
  }
  return { ok: true, session };
}
