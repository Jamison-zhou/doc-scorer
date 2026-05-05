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

function AtRegisterCta({ children, disabled }: { children: React.ReactNode; disabled?: boolean }) {
  const [hovered, setHovered] = React.useState(false);
  return (
    <button
      type="submit"
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        marginTop: 8,
        background: disabled ? "var(--ink-3)" : hovered ? "var(--terra, oklch(0.55 0.16 35))" : "var(--ink, oklch(0.20 0.030 280))",
        color: "var(--paper, oklch(0.975 0.012 75))",
        padding: "16px 24px",
        border: 0,
        borderRadius: 999,
        fontFamily: "var(--font-sans)",
        fontSize: 14.5,
        fontWeight: 500,
        cursor: disabled ? "wait" : "pointer",
        transition: "all 200ms",
        width: "100%",
        transform: hovered && !disabled ? "translateY(-2px)" : "none",
      }}
    >
      {children}
    </button>
  );
}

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

  const inputStyle: React.CSSProperties = {
    fontFamily: "var(--font-sans)",
    fontSize: 15,
    padding: "14px 18px",
    background: "var(--paper, oklch(0.975 0.012 75))",
    border: "1px solid var(--line, oklch(0.86 0.018 75))",
    borderRadius: 14,
    color: "var(--ink, oklch(0.20 0.030 280))",
    outline: "none",
    transition: "all 160ms",
    width: "100%",
    boxSizing: "border-box" as const,
  };

  const handleFocusStyle = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
    e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
    e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.10)";
  };

  const handleBlurStyle = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
    e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
    e.currentTarget.style.boxShadow = "none";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 380, width: "100%" }}>
      {/* 移动端 wordmark */}
      <div className="lg:hidden" style={{ textAlign: "center", marginBottom: 8 }}>
        <span style={{ fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)", fontSize: 24, letterSpacing: "-0.02em" }}>doc-scorer</span>
      </div>

      {/* 标题 */}
      <div style={{ marginBottom: 4 }}>
        <h1
          style={{
            fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
            fontSize: 28,
            fontWeight: 400,
            letterSpacing: "-0.02em",
            color: "var(--ink, oklch(0.20 0.030 280))",
            margin: 0,
            marginBottom: 4,
          }}
        >
          第一次来,<em style={{ color: "var(--terra, oklch(0.55 0.16 35))", fontStyle: "italic" }}>留个名字。</em>
        </h1>
        <p style={{ fontSize: 13, color: "var(--ink-3, oklch(0.52 0.014 280))", margin: 0 }}>
          首次使用,请输入真实姓名注册
        </p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {/* 姓名 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <label htmlFor="name" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2, oklch(0.34 0.022 280))" }}>
              姓名
            </label>
            <span style={{ fontSize: 12, color: "var(--ink-3)" }}>必须与花名册一致</span>
          </span>
          <input
            id="name"
            type="text"
            placeholder="您的姓名"
            autoComplete="name"
            maxLength={20}
            {...form.register("name")}
            onFocus={(e) => { onFieldFocus(); handleFocusStyle(e); }}
            onBlur={(e) => { onFieldBlur(); handleBlurStyle(e); }}
            style={inputStyle}
          />
          {form.formState.errors.name && (
            <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
              {form.formState.errors.name.message}
            </p>
          )}
        </div>

        {/* 账号(邮箱/手机) */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="account" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2, oklch(0.34 0.022 280))" }}>
            账号
          </label>
          <input
            id="account"
            type="text"
            inputMode="email"
            placeholder="邮箱或手机号"
            autoComplete="username"
            {...form.register("account")}
            onFocus={(e) => { onFieldFocus(); handleFocusStyle(e); }}
            onBlur={(e) => { onFieldBlur(); handleBlurStyle(e); }}
            style={inputStyle}
          />
          {form.formState.errors.account && (
            <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
              {form.formState.errors.account.message}
            </p>
          )}
        </div>

        {/* 部门 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="department" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2, oklch(0.34 0.022 280))" }}>
            部门
          </label>
          <select
            id="department"
            {...form.register("department")}
            onFocus={(e) => { onFieldFocus(); handleFocusStyle(e); }}
            onBlur={(e) => { onFieldBlur(); handleBlurStyle(e); }}
            defaultValue=""
            style={{
              ...inputStyle,
              appearance: "none",
              cursor: "pointer",
              backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 5l3 3 3-3' stroke='%2394a3b8' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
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
            <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
              {form.formState.errors.department.message}
            </p>
          )}
        </div>

        {/* 密码 + 强度条 + 浮层提示 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, position: "relative" }}>
          <label htmlFor="password" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2, oklch(0.34 0.022 280))" }}>
            密码
          </label>
          <div style={{ position: "relative" }}>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="≥ 8 位 · 含字母与数字"
              autoComplete="new-password"
              maxLength={100}
              {...form.register("password")}
              onFocus={(e) => {
                onFieldFocus();
                setPwHintOpen(true);
                e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
                e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.10)";
              }}
              onBlur={(e) => {
                onFieldBlur();
                setPwHintOpen(false);
                e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
                e.currentTarget.style.boxShadow = "none";
              }}
              style={{ ...inputStyle, paddingRight: 48 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "隐藏密码" : "显示密码"}
              aria-pressed={showPassword}
              tabIndex={-1}
              style={{
                position: "absolute",
                right: 14,
                top: "50%",
                transform: "translateY(-50%)",
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "var(--ink-3)",
                padding: 0,
                display: "flex",
                alignItems: "center",
              }}
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>

          {/* 强度条 */}
          <div
            role="status"
            aria-live="polite"
            style={{
              overflow: "hidden",
              maxHeight: showStrengthBar ? 6 : 0,
              opacity: showStrengthBar ? 1 : 0,
              marginTop: showStrengthBar ? 2 : 0,
              transition: "max-height 0.3s ease, opacity 0.3s ease, margin-top 0.3s ease",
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
                    background: strength >= i ? STRENGTH_COLORS[strength] : "var(--line, oklch(0.86 0.018 75))",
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
                background: "var(--paper, oklch(0.975 0.012 75))",
                borderRadius: 14,
                border: "1px solid var(--line, oklch(0.86 0.018 75))",
                boxShadow: "0 4px 16px oklch(0.20 0.04 280 / 0.08), 0 1px 3px oklch(0.20 0.04 280 / 0.04)",
              }}
            >
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 5 }}>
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
                        color: ok ? "var(--sage, oklch(0.50 0.07 175))" : "var(--ink-3, oklch(0.52 0.014 280))",
                        transition: "color 0.2s ease",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: "50%",
                          border: ok ? "1.5px solid var(--sage)" : "1.5px solid var(--line-2)",
                          background: ok ? "var(--sage)" : "transparent",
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
            <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        {/* 确认密码 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="confirm" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2, oklch(0.34 0.022 280))" }}>
            确认密码
          </label>
          <div style={{ position: "relative" }}>
            <input
              id="confirm"
              type={showConfirm ? "text" : "password"}
              placeholder="再输入一次密码"
              autoComplete="new-password"
              maxLength={100}
              {...form.register("confirm")}
              onFocus={(e) => {
                onFieldFocus();
                e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
                e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.10)";
              }}
              onBlur={(e) => {
                onFieldBlur();
                e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
                e.currentTarget.style.boxShadow = "none";
              }}
              style={{ ...inputStyle, paddingRight: 48 }}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? "隐藏密码" : "显示密码"}
              aria-pressed={showConfirm}
              tabIndex={-1}
              style={{
                position: "absolute",
                right: 14,
                top: "50%",
                transform: "translateY(-50%)",
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "var(--ink-3)",
                padding: 0,
                display: "flex",
                alignItems: "center",
              }}
            >
              {showConfirm ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>
          {form.formState.errors.confirm && (
            <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
              {form.formState.errors.confirm.message}
            </p>
          )}
        </div>

        {serverError && (
          <div
            style={{
              padding: "10px 14px",
              fontSize: 13,
              color: "var(--terra, oklch(0.55 0.16 35))",
              background: "var(--terra-soft, oklch(0.94 0.06 30))",
              border: "1px solid oklch(0.85 0.08 35)",
              borderRadius: 10,
            }}
            role="alert"
          >
            {serverError}
          </div>
        )}

        {/* CTA 按钮 */}
        <AtRegisterCta disabled={isLoading}>
          {isLoading ? "注册中..." : (
            <>
              登记入册
              <span style={{
                fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
                fontSize: 20,
                fontStyle: "italic",
                display: "inline-block",
              }}>→</span>
            </>
          )}
        </AtRegisterCta>
      </form>

      <p style={{ marginTop: 10, fontSize: 12, color: "var(--ink-3)", textAlign: "center", lineHeight: 1.6 }}>
        如注册失败请联系管理员。
      </p>

      <div style={{ textAlign: "center", fontSize: 13.5, color: "var(--ink-2)", marginTop: 12 }}>
        已有账号?{" "}
        <Link href="/login" style={{ color: "var(--terra, oklch(0.55 0.16 35))", fontWeight: 500, textDecoration: "none" }}>
          回到登录
        </Link>
      </div>
    </div>
  );
}
