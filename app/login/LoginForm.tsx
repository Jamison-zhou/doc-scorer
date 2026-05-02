"use client";

/**
 * LoginForm — /login 页表单 (P3 Task 6)
 * =====================================
 *
 * Client component（"use client"）：useState / 表单事件 / signIn() 都需要
 * 浏览器侧执行。壳由 app/login/page.tsx（server component）渲染。
 *
 * 登录调用：next-auth/react 的 signIn("credentials", { ..., redirect: false })
 * - 跟 Task 21 集成测试的 cookie jar 流程对齐（不依赖 NextAuth 自动重定向）
 * - 拿到 res.error 后由前端做错误映射 + 显示
 *
 * 错误映射：
 * - "ACCOUNT_LOCKED:<ms>" → 解析剩余分钟，显示"账号已锁定，X 分钟后重试"
 *   （authorize() throw 的 message，NextAuth 会原样透传到 res.error）
 * - "CredentialsSignin"   → 笼统提示"邮箱或密码错误"（NextAuth 默认 error name）
 * - 其他                  → 透传 raw message（开发期方便定位）
 *
 * 成功：router.push(callbackUrl) + router.refresh()
 * - callbackUrl 来自 ?callbackUrl=...（middleware 守卫被踢回 /login 时带上）
 * - 默认 "/"；refresh() 强制重新拉 server component 数据，让顶层 layout/RSC
 *   立刻看到新 session
 *
 * 样式：Tailwind 原生 class，无额外 UI 库。匹配 globals.css 的 surface/ink/rule
 * 设计 token（layout 的 body 已是 bg-surface text-ink）。
 */

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";

const LOCKED_PREFIX = "ACCOUNT_LOCKED:";

function formatLockoutMessage(raw: string): string {
  // raw 形如 "ACCOUNT_LOCKED:840000"（毫秒）
  const msStr = raw.slice(LOCKED_PREFIX.length);
  const ms = Number.parseInt(msStr, 10);
  if (!Number.isFinite(ms) || ms <= 0) {
    return "账号已锁定，请稍后再试，或联系管理员。";
  }
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `账号已锁定，约 ${minutes} 分钟后再试，或联系管理员。`;
}

function mapError(rawError: string): string {
  if (rawError.includes(LOCKED_PREFIX)) {
    // NextAuth 可能把原 message 包成 "...ACCOUNT_LOCKED:840000..."；抽出来格式化
    const idx = rawError.indexOf(LOCKED_PREFIX);
    return formatLockoutMessage(rawError.slice(idx));
  }
  if (rawError === "CredentialsSignin") {
    return "邮箱或密码不正确。";
  }
  return rawError;
}

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
        callbackUrl,
      });
      if (!res) {
        setError("登录请求失败，请重试。");
        return;
      }
      if (res.error) {
        setError(mapError(res.error));
        return;
      }
      router.push(callbackUrl);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="min-h-screen flex items-start justify-center px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md mt-20 rounded-lg border border-rule bg-surface-2 p-8 shadow-sm"
        noValidate
      >
        <h1 className="text-xl font-semibold text-ink mb-6 text-center">
          登录 doc-scorer
        </h1>

        <div className="space-y-4">
          <label className="block">
            <span className="block text-sm font-medium text-ink-soft mb-1">
              邮箱
            </span>
            <input
              type="email"
              required
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded border border-rule bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-sm font-medium text-ink-soft mb-1">
              密码
            </span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded border border-rule bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent outline-none"
            />
          </label>

          {error && (
            <p
              className="text-sm text-red-600"
              role="alert"
              aria-live="polite"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-ink-faint disabled:cursor-not-allowed transition-colors"
          >
            {pending ? "登录中…" : "登录"}
          </button>
        </div>

        <p className="mt-6 text-xs text-ink-mute text-center">
          首次登录请联系管理员开通账号
        </p>
      </form>
    </main>
  );
}
