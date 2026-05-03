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
import type { Session } from "next-auth";
import { AdminBrand } from "@/components/admin/AdminBrand";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import "./admin.css";

// layout 必须 dynamic (auth() session 不能 cache)
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // 只做必须的 auth gate;sidebar 角标由 AdminSidebar 自己用 SWR 异步拉,
  // 不阻塞 layout 出第一屏。
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (session.user.role !== "admin") redirect("/");

  const userName = session.user.name ?? session.user.email ?? "admin";
  const userEmail = session.user.email ?? "";

  return (
    <div className="app">
      <AdminBrand />
      <AdminTopBar userName={userName} userEmail={userEmail} />
      <AdminSidebar />
      <main className="main">{children}</main>
    </div>
  );
}
