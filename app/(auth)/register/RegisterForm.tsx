"use client";

/**
 * RegisterForm —— /register 表单列(P4 W2 Wave 5: 1:1 复刻 nortjobs 注册页)
 * ============================================================================
 *
 * 视觉来源:nortjobs.com/zh-CN/cadastro/candidato 抓取
 * 业务约束:本地是花名册校验注册,字段必须保留 account/password/confirm/department/name
 *
 * 复刻要点
 * --------
 * - 标题"完成注册" + 副标题"填写您的信息以完成注册"
 * - 输入框样式:h-[46px] / rounded-lg / bg-slate-50/50 / border-slate-100
 * - 密码框聚焦弹出浮层(4 项要求 + 强度条 4 段),实时勾选
 * - "创建账号"按钮:与 LoginForm 同款(胶囊·ink·hover ink-soft·150ms)
 * - "已有账号? 登录" cta-link 渐变划入(globals.css)
 *
 * 不复刻
 * ------
 * - Google/Apple OAuth(本地无 OAuth provider,不引入 placeholder)
 * - 生日字段(本地业务无此字段)
 *
 * 字段映射(nortjobs → 本地)
 * ---------------------------
 * - 全名 → name (花名册中的姓名)
 * - 邮箱 → account (邮箱或手机)
 * - 日期 → 拆解为 部门(select) + 替代位置
 *
 * 业务逻辑(沿用 Wave 1):错误码映射 → 高亮字段 / 顶层 banner、成功 → /login?registered=1。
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
        message: "账号格式不正确,请检查后重试。",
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

/* ============================================================== *
 * 密码强度规则(对照 nortjobs 4 项)
 * ============================================================== */

interface PasswordRule {
  label: string;
  test: (s: string) => boolean;
}

const PASSWORD_RULES: PasswordRule[] = [
  { label: "至少 6 个字符", test: (s) => s.length >= 6 },
  { label: "至少一个大写字母", test: (s) => /[A-Z]/.test(s) },
  { label: "至少一个小写字母", test: (s) => /[a-z]/.test(s) },
  { label: "至少一个数字或特殊字符", test: (s) => /[0-9!@#$%^&*(),.?":{}|<>_\-+=/\\[\]~`'';]/.test(s) },
];

function passwordStrengthCount(s: string): number {
  return PASSWORD_RULES.reduce((n, r) => n + (r.test(s) ? 1 : 0), 0);
}

const STRENGTH_COLORS = ["#e5e7eb", "#ef4444", "#f59e0b", "#84cc16", "#22c55e"];

export default function RegisterForm({ departments }: RegisterFormProps) {
  const router = useRouter();
  const shell = useAuthShell();

  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [serverError, setServerError] = React.useState<string>("");
  const [pwHintOpen, setPwHintOpen] = React.useState(false);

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

  React.useEffect(() => {
    shell.setShowPassword(anyShown);
  }, [anyShown, shell]);
  React.useEffect(() => {
    shell.setPasswordLength(maxLen);
  }, [maxLen, shell]);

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

  const strength = passwordStrengthCount(password);
  const showStrengthBar = pwHintOpen || password.length > 0;

  return (
    <div className="w-full max-w-[320px] mx-auto">
      {/* 移动端 wordmark(lg- 装饰区已隐藏) */}
      <div className="lg:hidden flex items-center justify-center text-lg font-semibold mb-8">
        <span className="font-display text-2xl tracking-tight">doc-scorer</span>
      </div>

      <h1 className="text-xl font-semibold tracking-tight text-ink mt-2">
        创建账号
      </h1>
      <p className="text-ink-mute text-sm mt-1 mb-5">
        首次使用,请输入真实姓名注册
      </p>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2.5 sm:space-y-3.5">
        {/* 全名 */}
        <div>
          <input
            id="name"
            type="text"
            placeholder="您的姓名"
            autoComplete="name"
            maxLength={20}
            {...form.register("name")}
            onFocus={onFieldFocus}
            onBlur={onFieldBlur}
            className="w-full h-[46px] px-4 py-3 rounded-lg border text-sm outline-none bg-surface-2 border-rule hover:border-rule-strong focus:border-ink focus:bg-surface placeholder:text-ink-mute transition-colors duration-200 ease-out"
          />
          {form.formState.errors.name && (
            <p className="text-xs text-bad font-medium mt-1" role="alert">
              {form.formState.errors.name.message}
            </p>
          )}
        </div>

        {/* 账号(邮箱/手机) */}
        <div>
          <input
            id="account"
            type="text"
            inputMode="email"
            placeholder="请输入账号"
            autoComplete="username"
            {...form.register("account")}
            onFocus={onFieldFocus}
            onBlur={onFieldBlur}
            className="w-full h-[46px] px-4 py-3 rounded-lg border text-sm outline-none bg-surface-2 border-rule hover:border-rule-strong focus:border-ink focus:bg-surface placeholder:text-ink-mute transition-colors duration-200 ease-out"
          />
          {form.formState.errors.account && (
            <p className="text-xs text-bad font-medium mt-1" role="alert">
              {form.formState.errors.account.message}
            </p>
          )}
        </div>

        {/* 部门(占据 nortjobs 日期框的位置) */}
        <div>
          <select
            id="department"
            {...form.register("department")}
            onFocus={onFieldFocus}
            onBlur={onFieldBlur}
            defaultValue=""
            className="w-full h-[46px] px-4 py-3 rounded-lg border text-sm outline-none bg-surface-2 border-rule hover:border-rule-strong focus:border-ink focus:bg-surface placeholder:text-ink-mute transition-colors duration-200 ease-out appearance-none cursor-pointer"
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 5l3 3 3-3' stroke='%2394a3b8' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "right 1rem center",
              paddingRight: "2.25rem",
            }}
          >
            <option value="" disabled>
              选择您所在的部门
            </option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          {form.formState.errors.department && (
            <p className="text-xs text-bad font-medium mt-1" role="alert">
              {form.formState.errors.department.message}
            </p>
          )}
        </div>

        {/* 密码 + 强度条 + 浮层提示 */}
        <div className="relative">
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="密码"
              autoComplete="new-password"
              maxLength={100}
              {...form.register("password")}
              onFocus={() => {
                onFieldFocus();
                setPwHintOpen(true);
              }}
              onBlur={() => {
                onFieldBlur();
                setPwHintOpen(false);
              }}
              className="w-full h-[46px] pl-4 pr-11 py-3 rounded-lg border transition-all duration-300 text-sm outline-none bg-slate-50/50 border-slate-100 hover:border-slate-200 focus:border-slate-400 focus:bg-white"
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

          {/* 强度条:4 段,根据 strength 个数染色 */}
          <div
            role="status"
            aria-live="polite"
            style={{
              overflow: "hidden",
              maxHeight: showStrengthBar ? 6 : 0,
              opacity: showStrengthBar ? 1 : 0,
              marginTop: showStrengthBar ? 6 : 0,
              transition:
                "max-height 0.3s ease, opacity 0.3s ease, margin-top 0.3s ease",
            }}
          >
            <div style={{ display: "flex", gap: 3 }}>
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    height: 3,
                    borderRadius: 1.5,
                    background:
                      strength >= i
                        ? STRENGTH_COLORS[strength]
                        : "#e5e7eb",
                    transition: "background 0.3s ease",
                  }}
                />
              ))}
            </div>
          </div>

          {/* 浮层提示气泡 */}
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              right: 0,
              zIndex: 50,
              marginTop: 4,
              opacity: pwHintOpen ? 1 : 0,
              transform: pwHintOpen ? "translateY(0)" : "translateY(-4px)",
              pointerEvents: pwHintOpen ? "auto" : "none",
              transition: "opacity 0.2s ease, transform 0.2s ease",
            }}
          >
            <div
              style={{
                padding: "12px 14px",
                background: "#ffffff",
                borderRadius: 10,
                border: "1px solid #e5e7eb",
                boxShadow:
                  "0 4px 16px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)",
              }}
            >
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: 5,
                }}
              >
                {PASSWORD_RULES.map((rule) => {
                  const ok = rule.test(password);
                  return (
                    <li
                      key={rule.label}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 12,
                        color: ok ? "#16a34a" : "#6b7280",
                        transition: "color 0.2s ease",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: "50%",
                          border: ok ? "1.5px solid #16a34a" : "1.5px solid #d1d5db",
                          background: ok ? "#16a34a" : "transparent",
                          color: "#fff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          transition: "all 0.2s ease",
                          fontSize: 9,
                          lineHeight: 1,
                        }}
                      >
                        {ok ? "✓" : ""}
                      </span>
                      {rule.label}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {form.formState.errors.password && (
            <p className="text-xs text-bad font-medium mt-1" role="alert">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        {/* 确认密码 */}
        <div>
          <div className="relative">
            <input
              id="confirm"
              type={showConfirm ? "text" : "password"}
              placeholder="密码确认"
              autoComplete="new-password"
              maxLength={100}
              {...form.register("confirm")}
              onFocus={onFieldFocus}
              onBlur={onFieldBlur}
              className="w-full h-[46px] pl-4 pr-11 py-3 rounded-lg border transition-all duration-300 text-sm outline-none bg-slate-50/50 border-slate-100 hover:border-slate-200 focus:border-slate-400 focus:bg-white"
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
            <p className="text-xs text-bad font-medium mt-1" role="alert">
              {form.formState.errors.confirm.message}
            </p>
          )}
        </div>

        {serverError && (
          <div
            className="login-inline-alert p-3 text-sm text-bad bg-bad/5 border border-bad/30 rounded-lg"
            role="alert"
          >
            {serverError}
          </div>
        )}

        {/* 主按钮 — 与 LoginForm "登录" 同款(胶囊·ink·hover ink-soft) */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full h-12 rounded-full font-medium tracking-tight bg-ink text-surface hover:bg-ink-soft active:bg-ink/95 disabled:bg-ink-faint disabled:cursor-wait transition-colors duration-150 ease-out inline-flex items-center justify-center gap-2"
        >
          {isLoading ? "注册中..." : "创建账号"}
        </button>
      </form>

      <p className="mt-3 text-xs text-ink-mute leading-relaxed text-center">
        如注册失败请联系管理员。
      </p>

      <div className="text-center text-sm text-ink-mute mt-4">
        已有账号?{" "}
        <Link href="/login" className="cta-link">
          登录
        </Link>
      </div>
    </div>
  );
}
