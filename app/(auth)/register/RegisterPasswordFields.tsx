"use client";

import * as React from "react";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import {
  PASSWORD_RULES,
  STRENGTH_COLORS,
  type RegisterFormValues,
} from "./registerFormModel";

interface RegisterPasswordFieldsProps {
  register: UseFormRegister<RegisterFormValues>;
  errors: FieldErrors<RegisterFormValues>;
  password: string;
  strength: number;
  showStrengthBar: boolean;
  showPassword: boolean;
  showConfirm: boolean;
  pwHintOpen: boolean;
  inputStyle: React.CSSProperties;
  onFieldFocus: () => void;
  onFieldBlur: () => void;
  onInputFocusStyle: (event: React.FocusEvent<HTMLInputElement>) => void;
  onInputBlurStyle: (event: React.FocusEvent<HTMLInputElement>) => void;
  onPasswordHintOpenChange: (open: boolean) => void;
  onShowPasswordChange: (next: boolean) => void;
  onShowConfirmChange: (next: boolean) => void;
}

export function RegisterPasswordFields({
  register,
  errors,
  password,
  strength,
  showStrengthBar,
  showPassword,
  showConfirm,
  pwHintOpen,
  inputStyle,
  onFieldFocus,
  onFieldBlur,
  onInputFocusStyle,
  onInputBlurStyle,
  onPasswordHintOpenChange,
  onShowPasswordChange,
  onShowConfirmChange,
}: RegisterPasswordFieldsProps) {
  return (
    <>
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
            {...register("password")}
            onFocus={(event) => {
              onFieldFocus();
              onPasswordHintOpenChange(true);
              onInputFocusStyle(event);
            }}
            onBlur={(event) => {
              onFieldBlur();
              onPasswordHintOpenChange(false);
              onInputBlurStyle(event);
            }}
            style={{ ...inputStyle, paddingRight: 48 }}
          />
          <PasswordVisibilityButton
            visible={showPassword}
            onClick={() => onShowPasswordChange(!showPassword)}
          />
        </div>

        <PasswordStrengthBar visible={showStrengthBar} strength={strength} />
        <PasswordHint open={pwHintOpen} password={password} />

        {errors.password && (
          <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
            {errors.password.message}
          </p>
        )}
      </div>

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
            {...register("confirm")}
            onFocus={(event) => {
              onFieldFocus();
              onInputFocusStyle(event);
            }}
            onBlur={(event) => {
              onFieldBlur();
              onInputBlurStyle(event);
            }}
            style={{ ...inputStyle, paddingRight: 48 }}
          />
          <PasswordVisibilityButton
            visible={showConfirm}
            onClick={() => onShowConfirmChange(!showConfirm)}
          />
        </div>
        {errors.confirm && (
          <p style={{ fontSize: 12, color: "var(--terra, oklch(0.55 0.16 35))", margin: 0 }} role="alert">
            {errors.confirm.message}
          </p>
        )}
      </div>
    </>
  );
}

function PasswordVisibilityButton({ visible, onClick }: { visible: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={visible ? "隐藏密码" : "显示密码"}
      aria-pressed={visible}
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
      {visible ? <EyeOffIcon /> : <EyeIcon />}
    </button>
  );
}

function PasswordStrengthBar({ visible, strength }: { visible: boolean; strength: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        overflow: "hidden",
        maxHeight: visible ? 6 : 0,
        opacity: visible ? 1 : 0,
        marginTop: visible ? 2 : 0,
        transition: "max-height 0.3s ease, opacity 0.3s ease, margin-top 0.3s ease",
      }}
    >
      <div style={{ display: "flex", gap: 3 }}>
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            style={{
              flex: 1,
              height: 3,
              borderRadius: 1.5,
              background: strength >= step ? STRENGTH_COLORS[strength] : "var(--line, oklch(0.86 0.018 75))",
              transition: "background 0.3s ease",
            }}
          />
        ))}
      </div>
    </div>
  );
}

function PasswordHint({ open, password }: { open: boolean; password: string }) {
  return (
    <div
      style={{
        position: "absolute",
        top: "100%",
        left: 0,
        right: 0,
        zIndex: 50,
        marginTop: 4,
        opacity: open ? 1 : 0,
        transform: open ? "translateY(0)" : "translateY(-4px)",
        pointerEvents: open ? "auto" : "none",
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
  );
}
