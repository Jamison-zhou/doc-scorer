/**
 * RBAC 权限系统 - 服务端核心
 * ============================
 *
 * 角色定位:
 *   - 定义所有 permission key 常量(module:* 和 action:*)
 *   - 提供默认权限矩阵(硬编码,不查 DB)
 *   - 提供 getRolePermissions() 直接返回 DEFAULT_PERMISSIONS[role] set
 *   - 提供 requirePermission(key) helper 给 admin route 用
 *   - 提供 hasPermission(session, key) 给 SSR page / sidebar 用
 *
 * 设计要点:
 *   1. 权限 key 用字符串(不用 enum)便于扩展.
 *   2. 权限矩阵硬编码在 DEFAULT_PERMISSIONS. 如需调整,修改此文件并提交 PR.
 *   3. requirePermission 返回跟 requireAdmin 同款 discriminated union.
 *   4. 不再查 DB / 不再有缓存 — 内部工具 50 人规模无需动态权限.
 */

import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { auth } from "./auth";
import type { Role } from "@/lib/generated/prisma";
import { headers } from "next/headers";
import { getToken } from "next-auth/jwt";
import { isSessionForceLoggedOut } from "./forceLogout";

// =================================================================== //
// Permission key 常量
// =================================================================== //

/** 模块入口权限 — 控制 sidebar 显隐 + page route 准入 */
export const MODULE_PERMISSIONS = {
  overview: "module:overview", // 概览 / 搜索 / sidebar-counts
  standards: "module:standards", // 标准模块管理
  cases: "module:cases", // 项目案例库
  runlogs: "module:runlogs", // 运行日志
  samples: "module:samples", // 样本与回归
  roster: "module:roster", // 员工花名册
  users: "module:users", // 用户管理
  llm: "module:llm", // AI 配置
  snapshots: "module:snapshots", // 配置快照
  usage: "module:usage", // 用量统计
  maintenance: "module:maintenance", // 数据维护
  settings: "module:settings", // 系统设置 (含 .env / DB 关键配置, 仅 admin)
  conversions: "module:conversions", // 需求转换 (从 0-issue run 转 B 级需求清单)
  ops: "module:ops", // 运维 / 内部工具入口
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
} as const;

export const ALL_PERMISSIONS = [
  ...Object.values(MODULE_PERMISSIONS),
  ...Object.values(ACTION_PERMISSIONS),
] as const;

export type PermissionKey = (typeof ALL_PERMISSIONS)[number];

// =================================================================== //
// 默认权限矩阵 (硬编码,如需调整修改此常量并提交 PR)
// =================================================================== //

/**
 * 默认权限矩阵.
 * 当前活跃角色: admin / director / pm / presales
 * legacy 角色 (region_pm / standards_pm / product_new / product) 已合并到 pm,
 * 保留默认值以便旧数据 graceful 工作.
 */
export const DEFAULT_PERMISSIONS: Record<Role, PermissionKey[]> = {
  presales: [],

  // admin: 全部
  admin: ALL_PERMISSIONS as unknown as PermissionKey[],

  // director: 只读全局视图 + 导出
  director: [
    "module:overview",
    "module:standards",
    "module:cases",
    "module:usage",
    "action:case_export",
  ],

  // PM: 标准模块 / 案例 / 运行日志 / 样本 / 用量 / 需求转换 + 导出
  pm: [
    "module:overview",
    "module:standards",
    "module:cases",
    "module:runlogs",
    "module:samples",
    "module:usage",
    "module:conversions",
    "action:case_export",
    "action:runlog_export",
  ],

  // ───── legacy 角色 (向后兼容,迁移脚本已把所有用户改成 pm,这里保留默认值兜底) ─────
  region_pm: [
    "module:cases",
    "module:runlogs",
    "action:case_export",
    "action:runlog_export",
  ],
  standards_pm: [
    "module:standards",
    "module:cases",
    "module:samples",
  ],
  product_new: [
    "module:cases",
  ],
  product: [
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
 * 取指定 role 的权限集合.直接从 DEFAULT_PERMISSIONS 返回,不查 DB.
 * 权限现在硬编码;如需调整,修改 DEFAULT_PERMISSIONS 并提交 PR.
 */
export function getRolePermissions(role: Role): Promise<Set<string>> {
  return Promise.resolve(new Set(DEFAULT_PERMISSIONS[role] ?? []));
}

/**
 * 同步检查(给 SSR / 客户端 session 用).
 * 需要先把 permissions 注入 session 里.
 *
 * admin role 兜底视为有所有权限 — 与 middleware / requirePermission 一致.
 * 这样可避免:
 *   1. 旧 session permissions 数组为空时 admin 被误拦
 *   2. 新加 permission key 后, 未重新登录的 admin 被误拦
 */
export function hasPermission(
  session: Session | null,
  key: PermissionKey | string,
): boolean {
  if (!session?.user) return false;
  if ((session.user as { role?: Role }).role === "admin") return true;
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
  const uid = (session.user as { id?: string }).id;
  if (uid) {
    const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
    if (secret) {
      let h: Awaited<ReturnType<typeof headers>> | undefined;
      try {
        h = await headers();
      } catch {
        // 单测 / 无 request scope 时跳过 force_logout 校验
      }
      if (h) {
        const token = await getToken({
          req: { headers: h } as Parameters<typeof getToken>[0]["req"],
          secret,
          secureCookie: process.env.NODE_ENV === "production",
        });
        if (
          typeof token?.iat === "number" &&
          (await isSessionForceLoggedOut(uid, token.iat))
        ) {
          return {
            ok: false,
            response: NextResponse.json(
              { error: "SESSION_EXPIRED", message: "会话已失效,请重新登录" },
              { status: 401 },
            ),
          };
        }
      }
    }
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
  if (role === "admin") return { ok: true, session };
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
