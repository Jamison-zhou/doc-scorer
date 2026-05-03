/**
 * /admin 路由共享 layout (Server Component) — P4 Task 13
 *
 * Gate 策略:middleware (lib/platform/middleware) 已对 ADMIN_PREFIXES 做过
 * role==="admin" 校验,这里在 server component 里再调一次 auth() 作为防御性双保险
 * (middleware 失效 / runtime 误配时不至于把数据漏到非 admin 用户)。
 *
 * 失败 redirect 而不是 throw:
 *   - 未登录 → /login (理论上 middleware 已重定向,这里兜底)
 *   - 已登录但非 admin → / (返回首页)
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { AdminTopNav } from "@/components/admin/AdminTopNav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "admin") redirect("/");

  const userName = session.user.name ?? session.user.email ?? "admin";

  return (
    <div className="min-h-screen flex flex-col">
      <AdminTopNav userName={userName} />
      <main className="flex-1 bg-slate-50">{children}</main>
    </div>
  );
}
