"use client";

/**
 * LoginForm —— /login 表单列 · Atelier 视觉改版
 * ============================================================
 *
 * 业务逻辑完全不变:
 *   - account = email OR 11 位手机号(refine)
 *   - LOCKED_PREFIX 解析剩余分钟
 *   - signIn("credentials") 走 NextAuth Credentials Provider
 *   - ?registered=1 → 显示"注册成功"绿条
 *
 * 视觉改版 (Atelier):
 *   - Fraunces 衬线标题 + 斜体 terra 副标题
 *   - 输入框 14px radius, focus 时 terra 描边 + 4px halo
 *   - CTA pill 圆角, hover 变 terra + 上移 -2px
 *   - 分隔线 + 「或」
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
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 380, width: "100%" }}>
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
          欢迎回来,<em style={{ color: "var(--terra, oklch(0.55 0.16 35))", fontStyle: "italic" }}>稿子等你。</em>
        </h1>
        <p style={{ fontSize: 13, color: "var(--ink-3, oklch(0.52 0.014 280))", margin: 0 }}>
          需求文档预审 · 请输入账号信息
        </p>
      </div>

      {justRegistered && (
        <div
          style={{
            padding: "10px 14px",
            fontSize: 13,
            color: "var(--ok, oklch(0.50 0.07 175))",
            background: "var(--ok-soft, oklch(0.94 0.04 165))",
            border: "1px solid oklch(0.80 0.05 175)",
            borderRadius: 10,
          }}
          role="status"
        >
          注册成功,请使用刚刚注册的账号登录。
        </div>
      )}

      <form onSubmit={form.handleSubmit(onSubmit)} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* 账号字段 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <label htmlFor="account" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2, oklch(0.34 0.022 280))" }}>
              账号
            </label>
          </span>
          <input
            id="account"
            type="text"
            inputMode="email"
            placeholder="邮箱或手机号"
            autoComplete="username"
            {...form.register("account")}
            onFocus={(e) => {
              shell.setIsTyping(true);
              e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
              e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.10)";
            }}
            onBlur={(e) => {
              shell.setIsTyping(false);
              e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
              e.currentTarget.style.boxShadow = "none";
            }}
            style={inputStyle}
          />
          {form.formState.errors.account && (
            <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
              {form.formState.errors.account.message}
            </p>
          )}
        </div>

        {/* 密码字段 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <label htmlFor="password" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2, oklch(0.34 0.022 280))" }}>
              密码
            </label>
            <span style={{ fontSize: 12.5, color: "var(--ink-3, oklch(0.52 0.014 280))", cursor: "default" }} title="忘记密码请联系管理员重置">
              忘记了 ?
            </span>
          </span>
          <div style={{ position: "relative" }}>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="至少 8 位"
              {...form.register("password")}
              style={{ ...inputStyle, paddingRight: 48 }}
              onFocusCapture={(e) => {
                e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
                e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.10)";
              }}
              onBlurCapture={(e) => {
                e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
                e.currentTarget.style.boxShadow = "none";
              }}
            />
            <button
              type="button"
              onClick={() => setShowPasswordLocal((v) => !v)}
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
          {form.formState.errors.password && (
            <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        {/* 记住我 */}
        <label
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            fontSize: 13.5,
            color: "var(--ink-2, oklch(0.34 0.022 280))",
            cursor: "pointer",
            margin: "4px 0",
          }}
        >
          <input
            id="remember"
            type="checkbox"
            defaultChecked
            style={{ width: 16, height: 16, accentColor: "var(--terra, oklch(0.55 0.16 35))" }}
          />
          <span>七日内保持登录</span>
        </label>

        {error && (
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
            {error}
          </div>
        )}

        {/* CTA 按钮 */}
        <AtAuthCta disabled={isLoading}>
          {isLoading ? "登录中..." : (
            <>
              进入
              <span style={{
                fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
                fontSize: 20,
                fontStyle: "italic",
                display: "inline-block",
              }}>→</span>
            </>
          )}
        </AtAuthCta>

        {/* 分隔线 */}
        <div style={{ textAlign: "center", fontSize: 12, color: "var(--ink-3)", margin: "4px 0", position: "relative" }}>
          <span style={{ background: "oklch(1 0 0 / 0.55)", padding: "0 12px", position: "relative", zIndex: 1 }}>或</span>
          <div aria-hidden style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 1, background: "var(--line, oklch(0.86 0.018 75))" }} />
        </div>

        <div style={{ textAlign: "center", fontSize: 13.5, color: "var(--ink-2)" }}>
          还没有账号?{" "}
          <Link href="/register" style={{ color: "var(--terra, oklch(0.55 0.16 35))", fontWeight: 500, textDecoration: "none" }}>
            联系管理员开户
          </Link>
        </div>
      </form>
    </div>
  );
}

function AtAuthCta({ children, disabled, onClick }: {
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const [hovered, setHovered] = React.useState(false);
  return (
    <button
      type={onClick ? "button" : "submit"}
      disabled={disabled}
      onClick={onClick}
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
