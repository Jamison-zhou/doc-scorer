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
import { useAuthShell } from "../AuthShellContext";
import { RegisterCta } from "./RegisterCta";
import { RegisterPasswordFields } from "./RegisterPasswordFields";
import {
  buildRegisterPayload,
  passwordStrengthCount,
  registerSchema,
  type RegisterFormValues,
} from "./registerFormModel";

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
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildRegisterPayload(values)),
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

  const handleFocusStyle = (event: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
    event.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
    event.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.10)";
  };

  const handleBlurStyle = (event: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
    event.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
    event.currentTarget.style.boxShadow = "none";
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
            onFocus={(event) => { onFieldFocus(); handleFocusStyle(event); }}
            onBlur={(event) => { onFieldBlur(); handleBlurStyle(event); }}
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
            onFocus={(event) => { onFieldFocus(); handleFocusStyle(event); }}
            onBlur={(event) => { onFieldBlur(); handleBlurStyle(event); }}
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
            onFocus={(event) => { onFieldFocus(); handleFocusStyle(event); }}
            onBlur={(event) => { onFieldBlur(); handleBlurStyle(event); }}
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
            {departments.map((department) => (
              <option key={department} value={department}>
                {department}
              </option>
            ))}
          </select>
          {form.formState.errors.department && (
            <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
              {form.formState.errors.department.message}
            </p>
          )}
        </div>

        <RegisterPasswordFields
          register={form.register}
          errors={form.formState.errors}
          password={password}
          strength={strength}
          showStrengthBar={showStrengthBar}
          showPassword={showPassword}
          showConfirm={showConfirm}
          pwHintOpen={pwHintOpen}
          inputStyle={inputStyle}
          onFieldFocus={onFieldFocus}
          onFieldBlur={onFieldBlur}
          onInputFocusStyle={handleFocusStyle}
          onInputBlurStyle={handleBlurStyle}
          onPasswordHintOpenChange={setPwHintOpen}
          onShowPasswordChange={setShowPassword}
          onShowConfirmChange={setShowConfirm}
        />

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
        <RegisterCta disabled={isLoading}>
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
        </RegisterCta>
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
