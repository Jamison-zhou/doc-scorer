/**
 * /admin/users —— M0 用户管理列表 (P4 Phase 1 重写, Server Component)
 *
 * SSR 拉初始 users + currentUserId 给 UserTable。
 * counter 等动态信息全在 UserTable 内部 SWR mutate 后实时更新,
 * 这里不再写顶部"X 个账号"(避免 SSR vs SWR 两端不同步)。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { UserTable } from "@/components/admin/UserTable";
import type { Session } from "next-auth";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const session = (await auth()) as Session | null;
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

  return <UserTable initial={users} currentUserId={currentUserId} />;
}
