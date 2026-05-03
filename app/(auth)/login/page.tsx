/**
 * /login 页 — server component 壳 (P3 Task 6)
 * ===========================================
 *
 * 职责：
 * 1. 已登录用户访问 /login 直接 redirect 到 callbackUrl（默认 "/"），避免重复登录
 * 2. 渲染 LoginForm（client component，所有交互在那里）
 *
 * 严格按 Next.js 14 App Router server/client 拆分：
 * - 本文件无 "use client"，默认 server component → 可在服务端调 auth() 拿 session
 * - LoginForm 自己加 "use client" → 才能用 useState / signIn / useRouter
 *
 * Next.js 14.2.x 的 searchParams 是同步对象 `{ [key]: string | string[] }`
 * （Next 15 才改成 Promise）。本仓库 next@14.2.3，按同步形式声明。
 */

import { redirect } from "next/navigation";
import { auth } from "@/lib/platform/auth";
import LoginForm from "./LoginForm";

export const metadata = {
  title: "登录 · doc-scorer",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: { callbackUrl?: string };
}) {
  const session = await auth();
  // 安全:callbackUrl 只接受相对路径(防 open redirect 攻击)
  const raw = searchParams?.callbackUrl;
  const callbackUrl = raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  if (session?.user) {
    redirect(callbackUrl);
  }
  return <LoginForm />;
}
