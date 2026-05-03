/**
 * /admin/users —— M0 用户管理列表 (P4 Task 15, Server Component)
 *
 * 职责:SSR 拉初始用户列表,把 currentUserId 一并下发 (UserTable 用于 SELF_GUARD UI)。
 *
 * 鉴权:admin/layout.tsx 已守 role==admin,这里再 await auth() 仅取 session.user.id。
 *
 * 列表无分页 (M0 简化,< 200 用户场景充足);UserTable 用 SWR 重拉,initial 来自 SSR。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { UserTable } from "@/components/admin/UserTable";
import type { Session } from "next-auth";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const session = (await auth()) as Session | null;
  // layout 已守鉴权,这里只为拿 currentUserId
  const currentUserId = session?.user?.id ?? "";

  const users = await db.user.findMany({
    select: {
      id: true,
      email: true,
      phone: true,
      name: true,
      role: true,
      is_active: true,
      daily_quota: true,
      last_login_at: true,
      created_at: true,
    },
    orderBy: { created_at: "desc" },
  });

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="flex items-baseline justify-between mb-4">
        <h1 className="text-lg font-medium">用户管理</h1>
        <span className="text-xs text-slate-500">{users.length} 个账号</span>
      </div>
      <UserTable initial={users} currentUserId={currentUserId} />
    </div>
  );
}
