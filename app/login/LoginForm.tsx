"use client";

/**
 * LoginForm —— /login 页(P4 W2 v6:1:1 复刻 careercompass)
 * ============================================================
 * 参考:https://github.com/arsh342/careercompass src/app/(auth)/login/page.tsx
 *      + src/components/ui/animated-characters.tsx
 *
 * 4 角色互动动画(Pupil/EyeBall/AnimatedCharacters)的实现细节,见
 * components/business/AnimatedCharacters.tsx —— /register 第二波也用同一份。
 *
 * 项目偏离(必要):
 *   - Firebase Auth → NextAuth signIn("credentials")
 *   - shadcn ui → 纯 Tailwind 自写(brief 不引 UI 库)
 *   - InteractiveHoverButton → 简化为 W1 风格 Button
 *   - 英文 "Welcome back!" → 中文(PRODUCT.md)
 *   - "Log in with Google" → 砍(P3 spec 不接 OAuth)
 *   - postimg.cc logo → wordmark "doc-scorer"
 *   - "Sign Up" → 中文 + link 到 /register(花名册式注册,P4 W2)
 *   - Forget password → /reset-password(占位页)
 *   - 业务错误处理保留 P3 LOCKED_PREFIX 解析
 *   - 账号字段支持 email OR 11 位手机号(P4 W2 加 phone 后)
 */

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signIn } from "next-auth/react";
import AnimatedCharacters from "@/components/business/AnimatedCharacters";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";

const LOCKED_PREFIX = "ACCOUNT_LOCKED:";

function formatLockoutMessage(raw: string): string {
  const ms = Number.parseInt(raw.slice(LOCKED_PREFIX.length), 10);
  if (!Number.isFinite(ms) || ms <= 0) return "账号已锁定,请稍后再试,或联系管理员。";
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `账号已锁定,约 ${minutes} 分钟后再试,或联系管理员。`;
}

function mapError(rawError: string): string {
  if (rawError.includes(LOCKED_PREFIX)) {
    const idx = rawError.indexOf(LOCKED_PREFIX);
    return formatLockoutMessage(rawError.slice(idx));
  }
  if (rawError === "CredentialsSignin") return "账号或密码不正确。";
  return rawError;
}

// 与后端 lib/platform/auth.ts EMAIL_RE / PHONE_RE 同步(故意写两份避免 server/client 共享)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
const PHONE_RE = /^1[3-9]\d{9}$/;

const loginSchema = z.object({
  account: z
    .string()
    .min(1, { message: "请输入账号。" })
    .refine((v) => EMAIL_RE.test(v.trim()) || PHONE_RE.test(v.trim()), {
      message: "请输入有效的邮箱或 11 位手机号。",
    }),
  password: z.string().min(6, { message: "密码至少 6 位。" }),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/";

  const [showPassword, setShowPassword] = React.useState(false);
  const [isTyping, setIsTyping] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  // ?registered=1 → 显示"注册成功"提示(register 成功后跳过来的)
  const justRegistered = params.get("registered") === "1";

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { account: "", password: "" },
  });

  const password = form.watch("password");

  const onSubmit = async (values: LoginFormValues) => {
    setIsLoading(true);
    setError("");
    try {
      // 邮箱小写化(手机号无需);auth.ts authorizeUser 内部还会再做一次 normalize 兜底
      const trimmed = values.account.trim();
      const normalized = EMAIL_RE.test(trimmed) ? trimmed.toLowerCase() : trimmed;
      const res = await signIn("credentials", {
        // NextAuth Credentials Provider 字段名仍叫 "email"(provider 配置里硬编码),
        // 但内容可以是邮箱或手机号 — auth.ts authorizeUser 会自动识别
        email: normalized,
        password: values.password,
        redirect: false,
        callbackUrl,
      });
      if (!res || res.error) {
        setError(mapError(res?.error ?? "登录请求失败,请重试。"));
        return;
      }
      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "网络异常,请重试");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen max-h-screen overflow-hidden grid lg:grid-cols-2">
      {/* 左侧:灰色渐变 + 角色 + 装饰 */}
      <div className="relative hidden lg:flex flex-col justify-between bg-gradient-to-br from-gray-400 via-gray-500 to-gray-600 p-12 text-white">
        {/* 顶部 wordmark */}
        <div className="relative z-20">
          <Link
            href="/"
            className="font-display text-xl font-semibold tracking-tight select-none hover:opacity-80 transition-opacity duration-150 ease-out"
          >
            doc-scorer
          </Link>
        </div>

        {/* 中部角色 */}
        <div className="relative z-20 flex items-end justify-center h-[500px]">
          <AnimatedCharacters
            isTyping={isTyping}
            showPassword={showPassword}
            passwordLength={password.length}
          />
        </div>

        {/* 底部链接 */}
        <div className="relative z-20 flex items-center gap-6 text-sm text-white/70">
          <Link href="/privacy" className="hover:text-white transition-colors duration-150 ease-out">
            隐私政策
          </Link>
          <Link href="/terms" className="hover:text-white transition-colors duration-150 ease-out">
            服务条款
          </Link>
        </div>

        {/* 装饰元素:网格 + blur 球 */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        />
        <div className="absolute top-1/4 right-1/4 w-64 h-64 bg-gray-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 left-1/4 w-96 h-96 bg-gray-300/20 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* 右侧:登录表单 */}
      <div className="flex items-center justify-center p-8 bg-surface">
        <div className="w-full max-w-[420px]">
          {/* 移动端 wordmark(lg- 隐藏) */}
          <div className="lg:hidden flex items-center justify-center text-lg font-semibold mb-12">
            <span className="font-display text-2xl tracking-tight">doc-scorer</span>
          </div>

          {/* 标题 */}
          <div className="text-center mb-10">
            <h1 className="text-3xl font-bold tracking-tight text-ink mb-2">欢迎回来!</h1>
            <p className="text-sm text-ink-mute">售前文档预审 · 请输入账号信息</p>
          </div>

          {/* 注册成功提示(从 /register 跳过来时) */}
          {justRegistered && (
            <div
              className="mb-6 p-3 text-sm text-ink bg-ok/10 border border-ok/30 rounded-lg"
              role="status"
            >
              注册成功,请使用刚刚注册的账号登录。
            </div>
          )}

          {/* 表单 */}
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            {/* 账号(邮箱 OR 手机号) */}
            <div className="space-y-2">
              <label htmlFor="account" className="text-sm font-medium text-ink">
                邮箱 / 手机号
              </label>
              <input
                id="account"
                type="text"
                inputMode="email"
                placeholder="you@example.com 或 13800138000"
                autoComplete="username"
                {...form.register("account")}
                onFocus={() => setIsTyping(true)}
                onBlur={() => setIsTyping(false)}
                className="w-full h-12 px-3 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
              />
              {form.formState.errors.account && (
                <p className="text-sm text-bad font-medium" role="alert">
                  {form.formState.errors.account.message}
                </p>
              )}
            </div>

            {/* Password */}
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium text-ink">
                密码
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  {...form.register("password")}
                  className="w-full h-12 pl-3 pr-10 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  aria-pressed={showPassword}
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink transition-colors duration-150 ease-out"
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {form.formState.errors.password && (
                <p className="text-sm text-bad font-medium" role="alert">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>

            {/* Remember + Forget */}
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-sm text-ink-soft cursor-pointer select-none">
                <input
                  id="remember"
                  type="checkbox"
                  defaultChecked
                  className="w-4 h-4 rounded border-rule accent-ink"
                />
                30 天内记住我
              </label>
              <Link
                href="/reset-password"
                className="text-sm text-ink hover:underline font-medium"
              >
                忘记密码?
              </Link>
            </div>

            {/* 登录失败错误 */}
            {error && (
              <div className="p-3 text-sm text-bad bg-bad/5 border border-bad/30 rounded-lg" role="alert">
                {error}
              </div>
            )}

            {/* 登录按钮 */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 rounded-full font-medium tracking-tight bg-ink text-surface hover:bg-ink-soft active:bg-ink/95 disabled:bg-ink-faint disabled:cursor-wait transition-colors duration-150 ease-out inline-flex items-center justify-center gap-2"
            >
              {isLoading ? "登录中..." : "登录"}
            </button>
          </form>

          {/* 注册链接 */}
          <div className="text-center text-sm text-ink-mute mt-8">
            还没有账号?{" "}
            <Link href="/register" className="text-ink font-medium hover:underline">
              立即注册
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
