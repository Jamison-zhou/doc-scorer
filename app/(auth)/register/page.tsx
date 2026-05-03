/**
 * /register —— 花名册式注册(P4 W2 Wave 2)
 * ============================================
 *
 * Server component shell:
 * 1. 已登录用户访问 /register 直接跳 / —— 没必要重复注册
 * 2. SSR 拉取部门列表(GET /api/auth/departments 同源 db 调用,免一次 client fetch)
 * 3. 渲染 <RegisterForm departments={...} /> 客户端组件
 *
 * 业务流(详见 app/api/auth/register/route.ts):
 *   选部门 + 填姓名 → 后端比对 EmployeeRoster(白名单)→ 通过则建 User + 绑定
 *   roster.user_id → 跳 /login?registered=1。同部门同名 → ROSTER_AMBIGUOUS。
 *
 * 不在这里:
 *   邮箱验证 / 短信验证(brief Q2 = 不做验证)
 *   自动登录(Q3 = 注册后跳登录页)
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import RegisterForm from "./RegisterForm";

export const metadata = {
  title: "注册 · doc-scorer",
};

async function loadDepartments(): Promise<string[]> {
  // 等同 GET /api/auth/departments 的 server-side 调用,避免 RegisterForm 挂载后再 fetch
  // (减少首屏空白下拉菜单 + 一次 round-trip)。
  const rows = await db.employeeRoster.findMany({
    where: { is_active: true },
    distinct: ["department"],
    select: { department: true },
    orderBy: { department: "asc" },
  });
  return rows.map((r) => r.department);
}

export default async function RegisterPage() {
  const session = await auth();
  if (session?.user) {
    redirect("/");
  }
  const departments = await loadDepartments();
  return <RegisterForm departments={departments} />;
}
