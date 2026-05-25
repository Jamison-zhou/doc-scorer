/**
 * /admin/users —— M0 用户管理列表 (P4 Phase 2 加 D 聚合)
 *
 * 列表为全量加载 (无服务端分页); UserTable 底部 footnote 已标注。
 * D 加聚合:每个 user 顺手聚合 30 天 run 数 + 最近 1 次 run 时间。
 * 从 UserTable 内部 cell-name 的 small 行展示(不加新列,不破坏宽度)。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import { UserTable } from "@/components/admin/UserTable";
import type { Session } from "next-auth";

// 用户操作频繁, cache 短一点 (10s);SWR mutate 在 UserTable 内部覆盖更短窗口
export const revalidate = 10;

export default async function AdminUsersPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:users")) redirect("/");
  const currentUserId = session?.user?.id ?? "";

  const since = new Date(Date.now() - 30 * 86_400_000);

  const [users, runStats] = await Promise.all([
    db.user.findMany({
      select: {
        id: true,
        email: true,
        phone: true,
        name: true,
        role: true,
        avatar_url: true,
        is_active: true,
        daily_quota: true,
        last_login_at: true,
        created_at: true,
      },
      orderBy: { created_at: "desc" },
    }),
    db.detectionRun.groupBy({
      by: ["user_id"],
      where: { started_at: { gte: since } },
      _count: { _all: true },
      _max: { started_at: true },
    }),
  ]);

  const statMap = new Map(
    runStats.map((r) => [r.user_id, { count: r._count._all, last: r._max.started_at?.toISOString() ?? null }]),
  );

  const enriched = users.map((u) => ({
    ...u,
    runs_30d: statMap.get(u.id)?.count ?? 0,
    last_run_at: statMap.get(u.id)?.last ?? null,
  }));

  return <UserTable initial={enriched} currentUserId={currentUserId} />;
}
