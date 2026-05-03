"use client";

/**
 * RegisterForm —— /register 页(P4 W2 Wave 2)
 * ===============================================
 * 沿用 /login 同款双栏布局(左 4 角色 + 右表单),保持品牌触感一致。
 * 角色组件直接 import components/business/AnimatedCharacters,无任何复刻代码。
 *
 * 与登录页的差异:
 *   - 字段从 2 个增加到 5 个(account / password / confirm / department / name)
 *     → 表单区调到 max-w-[460px],字段行距改 space-y-4(原 5)
 *   - 标题 "创建账号" / 副标 "首次使用请先注册"
 *   - 没有"记住我"/"忘记密码"
 *   - 提交按钮 "注册" / "注册中..."
 *   - 底部链接 "已有账号? 直接登录"
 *
 * 角色互动状态触发:
 *   - isTyping = 任意 input 当前 focus(account / name)
 *     - 故意不把 password / confirm focus 也算进去 —— 紫黑互望状态本意是"打字时探头看",
 *       密码字段更适合走 showPassword 那条线
 *   - showPassword + 密码或确认密码有内容 → 紫色背身 / 紫黑闭眼朝外(同 login)
 *
 * 错误码映射(对应 app/api/auth/register/route.ts 的 6 种 error 字段):
 *   INVALID_INPUT          → 顶层 banner 显示 message(zod 原文)
 *   ROSTER_NOT_FOUND       → 顶层 banner + 高亮"姓名"字段
 *   ROSTER_AMBIGUOUS       → 顶层 banner(联系管理员)
 *   ROSTER_ALREADY_REGISTERED → 顶层 banner + 提示去 /login
 *   ACCOUNT_TAKEN          → 高亮"账号"字段 + banner
 *   INTERNAL_ERROR / 网络  → 通用错误 banner
 *
 * 成功:router.replace("/login?registered=1") —— login 页解析这个 query 显示
 *      "注册成功"绿条提示。
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import AnimatedCharacters from "@/components/business/AnimatedCharacters";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";

// 与后端 lib/platform/auth.ts / register route 同步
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
  /** SSR 注入,免去客户端二次 fetch */
  departments: string[];
}

export default function RegisterForm({ departments }: RegisterFormProps) {
  const router = useRouter();

  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [isTyping, setIsTyping] = React.useState(false);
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

  // 角色 showPassword 触发:密码或确认密码任一可见且任一有内容
  const password = form.watch("password");
  const confirm = form.watch("confirm");
  const anyPasswordShown = showPassword || showConfirm;
  const anyPasswordLength = Math.max(password.length, confirm.length);

  const onSubmit = async (values: RegisterFormValues) => {
    setIsLoading(true);
    setServerError("");
    form.clearErrors(["account", "name"]); // 清掉上一次服务端给某字段标的红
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
        // 成功 — 跳登录页,带 ?registered=1 让 LoginForm 显示"注册成功"提示
        router.replace("/login?registered=1");
        return;
      }
      // 失败:解析错误码
      let payload: { error?: string; message?: string } = {};
      try {
        payload = await res.json();
      } catch {
        // 服务端返了非 JSON(罕见 — Nginx 等中间件错误页)
      }
      const code = payload.error ?? "UNKNOWN";
      const msg = payload.message ?? "注册失败,请稍后重试。";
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
          setServerError(msg);
          break;
        case "INVALID_INPUT":
          setServerError(msg);
          break;
        default:
          setServerError(msg);
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "网络异常,请重试。");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen max-h-screen overflow-hidden grid lg:grid-cols-2">
      {/* 左侧:灰色渐变 + 角色 + 装饰(与 /login 1:1 一致) */}
      <div className="relative hidden lg:flex flex-col justify-between bg-gradient-to-br from-gray-400 via-gray-500 to-gray-600 p-12 text-white">
        <div className="relative z-20">
          <Link
            href="/"
            className="font-display text-xl font-semibold tracking-tight select-none hover:opacity-80 transition-opacity duration-150 ease-out"
          >
            doc-scorer
          </Link>
        </div>

        <div className="relative z-20 flex items-end justify-center h-[500px]">
          <AnimatedCharacters
            isTyping={isTyping}
            showPassword={anyPasswordShown}
            passwordLength={anyPasswordLength}
          />
        </div>

        <div className="relative z-20 flex items-center gap-6 text-sm text-white/70">
          <Link href="/privacy" className="hover:text-white transition-colors duration-150 ease-out">
            隐私政策
          </Link>
          <Link href="/terms" className="hover:text-white transition-colors duration-150 ease-out">
            服务条款
          </Link>
        </div>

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

      {/* 右侧:注册表单 */}
      <div className="flex items-center justify-center p-8 bg-surface overflow-y-auto">
        <div className="w-full max-w-[460px] py-8">
          {/* 移动端 wordmark */}
          <div className="lg:hidden flex items-center justify-center text-lg font-semibold mb-10">
            <span className="font-display text-2xl tracking-tight">doc-scorer</span>
          </div>

          {/* 标题 */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold tracking-tight text-ink mb-2">创建账号</h1>
            <p className="text-sm text-ink-mute">售前文档预审 · 首次使用请先注册</p>
          </div>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* 账号 */}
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
                onFocus={() => setIsTyping(true)}
                onBlur={() => setIsTyping(false)}
                className="w-full h-11 px-3 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
              />
              {form.formState.errors.account && (
                <p className="text-xs text-bad font-medium" role="alert">
                  {form.formState.errors.account.message}
                </p>
              )}
            </div>

            {/* 密码 */}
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

            {/* 确认密码 */}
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

            {/* 部门 + 姓名(并列两栏) */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="department" className="text-sm font-medium text-ink">
                  部门
                </label>
                <select
                  id="department"
                  {...form.register("department")}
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
                  onFocus={() => setIsTyping(true)}
                  onBlur={() => setIsTyping(false)}
                  className="w-full h-11 px-3 rounded-md bg-surface text-ink text-sm border border-rule focus:border-ink focus:outline-none transition-colors duration-150 ease-out placeholder:text-ink-mute"
                />
                {form.formState.errors.name && (
                  <p className="text-xs text-bad font-medium" role="alert">
                    {form.formState.errors.name.message}
                  </p>
                )}
              </div>
            </div>

            {/* 顶层服务端错误 banner(ROSTER_AMBIGUOUS / INTERNAL / 网络) */}
            {serverError && (
              <div
                className="p-3 text-sm text-bad bg-bad/5 border border-bad/30 rounded-lg"
                role="alert"
              >
                {serverError}
              </div>
            )}

            {/* 注册按钮 */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 mt-2 rounded-full font-medium tracking-tight bg-ink text-surface hover:bg-ink-soft active:bg-ink/95 disabled:bg-ink-faint disabled:cursor-wait transition-colors duration-150 ease-out inline-flex items-center justify-center gap-2"
            >
              {isLoading ? "注册中..." : "注册"}
            </button>
          </form>

          {/* 提示语 + 登录链接 */}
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
      </div>
    </div>
  );
}
