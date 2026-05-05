/**
 * /admin 路由共享 layout (Server Component) — P4 Task 13/Phase 1 重写
 *
 * 设计基线:Claude design handoff (docscore-admin.css token 系)
 * grid:
 *   ┌─────────┬──────────────┐
 *   │  brand  │   top bar    │   48px
 *   ├─────────┼──────────────┤
 *   │         │              │
 *   │ sidebar │   main       │   1fr
 *   │  240px  │              │
 *   └─────────┴──────────────┘
 *
 * Gate:middleware 已守 admin role,layout 内 auth() 双保险,顺手取 user 信息推到
 * AdminTopBar (头像 + 邮箱)。
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import type { Session } from "next-auth";
import { AdminBrand } from "@/components/admin/AdminBrand";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { CommandPalette } from "@/components/admin/CommandPalette";

// layout 必须 dynamic (auth() session 不能 cache)
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // RBAC: middleware 已按 path → permission 拦截,这里只校验"有任意 admin 模块权限".
  // sidebar 按权限动态显示 menu items.
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  const permissions = session.user.permissions ?? [];
  const role = session.user.role;
  // admin role 兜底视为有所有权限 (避免 RBAC 上线前的旧 session permissions 数组为空被误拦)
  const hasAnyAdminAccess = role === "admin" || permissions.some((p) => p.startsWith("module:"));
  if (!hasAnyAdminAccess) redirect("/");

  const userName = session.user.name ?? session.user.email ?? "admin";
  const userEmail = session.user.email ?? "";

  // 拉自定义头像 URL — 跟业务端 TopNav 同款逻辑
  const profile = await db.user.findUnique({
    where: { id: session.user.id },
    select: { avatar_url: true },
  });

  return (
    <div className="app">
      <AdminBrand />
      <AdminTopBar userName={userName} userEmail={userEmail} userAvatarUrl={profile?.avatar_url} />
      <AdminSidebar permissions={permissions} role={role} />
      <main className="main">{children}</main>
      <CommandPalette />
    </div>
  );
}
