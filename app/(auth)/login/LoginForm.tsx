"use client";

/**
 * LoginForm —— /login 表单列(P4 W2 Wave 3:剥离双栏壳)
 * ============================================================
 *
 * Wave 3 重构:
 *   - 双栏壳子(灰色渐变 + 4 角色)迁到 app/(auth)/layout.tsx
 *   - 本组件只渲染 **表单列**,被 layout 放在 50% 宽的 form pane 里
 *   - 表单输入态(focus / showPassword / passwordLength)通过 useAuthShell
 *     推到 context,由 layout 装饰区的 AnimatedCharacters 消费
 *   - 路由 /login 切到 /register 时 layout 不 unmount,但 LoginForm 整体 unmount
 *     → 在卸载前把 context 清回 idle(否则 register mascot 会拿到残留 typing 态)
 *
 * 业务逻辑(不变,沿用 P4 W2 Wave 1):
 *   - account = email OR 11 位手机号(refine)
 *   - LOCKED_PREFIX 解析剩余分钟
 *   - signIn("credentials") 走 NextAuth Credentials Provider
 *   - ?registered=1 → 显示"注册成功"绿条
 */

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signIn } from "next-auth/react";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import { useAuthShell } from "../AuthShellContext";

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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
const PHONE_RE = /^1[3-9]\d{9}$/;

const loginSchema = z.object({
  account: z
    .string()
    .min(1, { message: "请输入账号。" })
    .refine((v) => EMAIL_RE.test(v.trim()) || PHONE_RE.test(v.trim()), {
      message: "账号格式不正确,请检查后重试。",
    }),
  password: z.string().min(6, { message: "密码至少 6 位。" }),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/";
  const justRegistered = params.get("registered") === "1";

  const shell = useAuthShell();
  const [showPassword, setShowPasswordLocal] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { account: "", password: "" },
  });

  const password = form.watch("password");

  // 推送 showPassword + passwordLength 到 shell
  React.useEffect(() => {
    shell.setShowPassword(showPassword);
  }, [showPassword, shell]);
  React.useEffect(() => {
    shell.setPasswordLength(password.length);
  }, [password.length, shell]);

  // 卸载时清 shell(防止残留态污染下个 auth 页)
  React.useEffect(() => {
    return () => {
      shell.setIsTyping(false);
      shell.setShowPassword(false);
      shell.setPasswordLength(0);
      shell.setMode("idle");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (values: LoginFormValues) => {
    setIsLoading(true);
    setError("");
    shell.setMode("submitting");
    try {
      const trimmed = values.account.trim();
      const normalized = EMAIL_RE.test(trimmed) ? trimmed.toLowerCase() : trimmed;
      const res = await signIn("credentials", {
        email: normalized,
        password: values.password,
        redirect: false,
        callbackUrl,
      });
      if (!res || res.error) {
        setError(mapError(res?.error ?? "登录请求失败,请重试。"));
        shell.setMode("error");
        return;
      }
      shell.setMode("success");
      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "网络异常,请重试");
      shell.setMode("error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[420px]">
      {/* 移动端 wordmark(lg- 装饰区已隐藏) */}
      <div className="lg:hidden flex items-center justify-center text-lg font-semibold mb-12">
        <span className="font-display text-2xl tracking-tight">doc-scorer</span>
      </div>

      <div className="text-center mb-10">
        <h1 className="text-3xl font-bold tracking-tight text-ink mb-2">欢迎回来!</h1>
        <p className="text-sm text-ink-mute">售前文档预审 · 请输入账号信息</p>
      </div>

      {justRegistered && (
        <div
          className="mb-6 p-3 text-sm text-ink bg-ok/10 border border-ok/30 rounded-lg"
          role="status"
        >
          注册成功,请使用刚刚注册的账号登录。
        </div>
      )}

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="account" className="text-sm font-medium text-ink">
            账号
          </label>
          <input
            id="account"
            type="text"
            inputMode="email"
            placeholder="请输入账号"
            autoComplete="username"
            {...form.register("account")}
            onFocus={() => shell.setIsTyping(true)}
            onBlur={() => shell.setIsTyping(false)}
            className="w-full h-12 px-3 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
          />
          {form.formState.errors.account && (
            <p className="text-sm text-bad font-medium" role="alert">
              {form.formState.errors.account.message}
            </p>
          )}
        </div>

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
              onClick={() => setShowPasswordLocal((v) => !v)}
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
          <span
            className="text-sm text-ink-mute select-none"
            title="忘记密码请联系管理员重置"
          >
            忘记密码? <span className="text-ink font-medium">联系管理员</span>
          </span>
        </div>

        {error && (
          <div className="p-3 text-sm text-bad bg-bad/5 border border-bad/30 rounded-lg" role="alert">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full h-12 rounded-full font-medium tracking-tight bg-ink text-surface hover:bg-ink-soft active:bg-ink/95 disabled:bg-ink-faint disabled:cursor-wait transition-colors duration-150 ease-out inline-flex items-center justify-center gap-2"
        >
          {isLoading ? "登录中..." : "登录"}
        </button>
      </form>

      <div className="text-center text-sm text-ink-mute mt-8">
        还没有账号?{" "}
        <Link href="/register" className="text-ink font-medium hover:underline">
          立即注册
        </Link>
      </div>
    </div>
  );
}
