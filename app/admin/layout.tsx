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
import { db } from "@/lib/platform/db";
import { AdminBrand } from "@/components/admin/AdminBrand";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import "./admin.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (session.user.role !== "admin") redirect("/");

  // 顺手聚合 sidebar 角标计数 (用户数 / 30 天 run 数),让 sidebar 不空着
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [userCount, runCount30d] = await Promise.all([
    db.user.count({ where: { is_active: true } }),
    db.detectionRun.count({ where: { started_at: { gte: since } } }),
  ]);

  const userName = session.user.name ?? session.user.email ?? "admin";
  const userEmail = session.user.email ?? "";

  return (
    <div className="app">
      <AdminBrand />
      <AdminTopBar userName={userName} userEmail={userEmail} />
      <AdminSidebar
        counts={{ users: userCount, runs: runCount30d }}
      />
      <main className="main">{children}</main>
    </div>
  );
}
