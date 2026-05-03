"use client";

/**
 * RegisterForm —— /register 表单列(P4 W2 Wave 3:剥离双栏壳)
 * ===============================================================
 *
 * Wave 3 重构(同 LoginForm 思路):
 *   - 双栏壳子(灰色渐变 + Mascot)迁到 app/(auth)/layout.tsx
 *   - 本组件只渲染表单列,被 layout 放在 50% 宽的 form pane 里
 *   - 表单输入态通过 useAuthShell 推到 context,layout 装饰区的 Mascot 消费
 *   - 卸载时清 shell 防污染
 *
 * 字段:account / password / confirm / department / name(沿用 Wave 2)
 * 错误码映射 → 高亮字段 / 顶层 banner(沿用 Wave 2)
 * 成功 → router.replace("/login?registered=1")
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import { useAuthShell } from "../AuthShellContext";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
const PHONE_RE = /^1[3-9]\d{9}$/;

const registerSchema = z
  .object({
    account: z
      .string()
      .min(1, { message: "请输入账号。" })
      .refine((v) => EMAIL_RE.test(v.trim()) || PHONE_RE.test(v.trim()), {
        message: "请输入有效的邮箱或 11 位手机号。",
      }),
    password: z.string().min(6, { message: "密码至少 6 位。" }),
    confirm: z.string().min(6, { message: "请再次输入密码。" }),
    department: z.string().min(1, { message: "请选择部门。" }),
    name: z
      .string()
      .min(1, { message: "请输入姓名。" })
      .max(20, { message: "姓名最长 20 字。" }),
  })
  .refine((v) => v.password === v.confirm, {
    message: "两次输入的密码不一致。",
    path: ["confirm"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

interface RegisterFormProps {
  departments: string[];
}

export default function RegisterForm({ departments }: RegisterFormProps) {
  const router = useRouter();
  const shell = useAuthShell();

  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [serverError, setServerError] = React.useState<string>("");

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      account: "",
      password: "",
      confirm: "",
      department: "",
      name: "",
    },
  });

  const password = form.watch("password");
  const confirm = form.watch("confirm");
  const anyShown = showPassword || showConfirm;
  const maxLen = Math.max(password.length, confirm.length);

  // 推 context
  React.useEffect(() => {
    shell.setShowPassword(anyShown);
  }, [anyShown, shell]);
  React.useEffect(() => {
    shell.setPasswordLength(maxLen);
  }, [maxLen, shell]);

  // 卸载清 shell
  React.useEffect(() => {
    return () => {
      shell.setIsTyping(false);
      shell.setShowPassword(false);
      shell.setPasswordLength(0);
      shell.setMode("idle");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (values: RegisterFormValues) => {
    setIsLoading(true);
    setServerError("");
    form.clearErrors(["account", "name"]);
    shell.setMode("submitting");
    try {
      const trimmedAccount = values.account.trim();
      const normalizedAccount = EMAIL_RE.test(trimmedAccount)
        ? trimmedAccount.toLowerCase()
        : trimmedAccount;
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: normalizedAccount,
          password: values.password,
          department: values.department,
          name: values.name.trim(),
        }),
      });
      if (res.status === 201) {
        shell.setMode("success");
        router.replace("/login?registered=1");
        return;
      }
      let payload: { error?: string; message?: string } = {};
      try {
        payload = await res.json();
      } catch {
        // 罕见
      }
      const code = payload.error ?? "UNKNOWN";
      const msg = payload.message ?? "注册失败,请稍后重试。";
      shell.setMode("error");
      switch (code) {
        case "ACCOUNT_TAKEN":
          form.setError("account", { type: "server", message: msg });
          setServerError("");
          break;
        case "ROSTER_NOT_FOUND":
          form.setError("name", { type: "server", message: msg });
          setServerError("");
          break;
        case "ROSTER_ALREADY_REGISTERED":
          form.setError("name", {
            type: "server",
            message: `${msg}(请改用 “直接登录”)`,
          });
          setServerError("");
          break;
        case "ROSTER_AMBIGUOUS":
        case "INVALID_INPUT":
        default:
          setServerError(msg);
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "网络异常,请重试。");
      shell.setMode("error");
    } finally {
      setIsLoading(false);
    }
  };

  const onFieldFocus = () => shell.setIsTyping(true);
  const onFieldBlur = () => shell.setIsTyping(false);

  return (
    <div className="w-full max-w-[460px] py-8">
      <div className="lg:hidden flex items-center justify-center text-lg font-semibold mb-10">
        <span className="font-display text-2xl tracking-tight">doc-scorer</span>
      </div>

      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-ink mb-2">创建账号</h1>
        <p className="text-sm text-ink-mute">售前文档预审 · 首次使用请先注册</p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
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
            onFocus={onFieldFocus}
            onBlur={onFieldBlur}
            className="w-full h-11 px-3 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
          />
          {form.formState.errors.account && (
            <p className="text-xs text-bad font-medium" role="alert">
              {form.formState.errors.account.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="text-sm font-medium text-ink">
            密码
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="至少 6 位"
              autoComplete="new-password"
              {...form.register("password")}
              onFocus={onFieldFocus}
              onBlur={onFieldBlur}
              className="w-full h-11 pl-3 pr-10 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "隐藏密码" : "显示密码"}
              aria-pressed={showPassword}
              tabIndex={-1}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink transition-colors duration-150 ease-out"
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>
          {form.formState.errors.password && (
            <p className="text-xs text-bad font-medium" role="alert">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="confirm" className="text-sm font-medium text-ink">
            确认密码
          </label>
          <div className="relative">
            <input
              id="confirm"
              type={showConfirm ? "text" : "password"}
              placeholder="再输入一次"
              autoComplete="new-password"
              {...form.register("confirm")}
              onFocus={onFieldFocus}
              onBlur={onFieldBlur}
              className="w-full h-11 pl-3 pr-10 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? "隐藏密码" : "显示密码"}
              aria-pressed={showConfirm}
              tabIndex={-1}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink transition-colors duration-150 ease-out"
            >
              {showConfirm ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>
          {form.formState.errors.confirm && (
            <p className="text-xs text-bad font-medium" role="alert">
              {form.formState.errors.confirm.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="department" className="text-sm font-medium text-ink">
              部门
            </label>
            <select
              id="department"
              {...form.register("department")}
              onFocus={onFieldFocus}
              onBlur={onFieldBlur}
              className="w-full h-11 px-3 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out appearance-none cursor-pointer"
              style={{
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 5l3 3 3-3' stroke='%236B6B6B' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "right 0.75rem center",
                paddingRight: "2rem",
              }}
            >
              <option value="" disabled>
                请选择...
              </option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            {form.formState.errors.department && (
              <p className="text-xs text-bad font-medium" role="alert">
                {form.formState.errors.department.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="name" className="text-sm font-medium text-ink">
              姓名
            </label>
            <input
              id="name"
              type="text"
              placeholder="花名册中的姓名"
              autoComplete="name"
              {...form.register("name")}
              onFocus={onFieldFocus}
              onBlur={onFieldBlur}
              className="w-full h-11 px-3 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
            />
            {form.formState.errors.name && (
              <p className="text-xs text-bad font-medium" role="alert">
                {form.formState.errors.name.message}
              </p>
            )}
          </div>
        </div>

        {serverError && (
          <div
            className="p-3 text-sm text-bad bg-bad/5 border border-bad/30 rounded-lg"
            role="alert"
          >
            {serverError}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full h-11 mt-2 rounded-full font-medium tracking-tight bg-ink text-surface hover:bg-ink-soft active:bg-ink/95 disabled:bg-ink-faint disabled:cursor-wait transition-colors duration-150 ease-out inline-flex items-center justify-center gap-2"
        >
          {isLoading ? "注册中..." : "注册"}
        </button>
      </form>

      <p className="mt-5 text-xs text-ink-mute leading-relaxed text-center">
        注册需姓名出现在公司花名册中。
        <br />
        如未找到,请联系管理员维护花名册。
      </p>

      <div className="text-center text-sm text-ink-mute mt-6">
        已有账号?{" "}
        <Link href="/login" className="text-ink font-medium hover:underline">
          直接登录
        </Link>
      </div>
    </div>
  );
}
