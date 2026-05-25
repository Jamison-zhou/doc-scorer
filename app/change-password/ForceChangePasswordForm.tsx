"use client";

/**
 * 强制改密表单 (Client Component)
 *
 * 改密成功后调 signOut 强制用户重新登录 (清掉 JWT 里的旧 password_must_change flag).
 */

import * as React from "react";
import { signOut } from "next-auth/react";
import { passwordSchema, PASSWORD_MIN_MESSAGE } from "@/lib/platform/passwordSchema";

const inputStyle: React.CSSProperties = {
  fontFamily: "var(--font-sans)",
  fontSize: 14,
  padding: "11px 18px",
  background: "oklch(1 0 0 / 0.6)",
  border: "1px solid var(--line, oklch(0.86 0.018 75))",
  borderRadius: 14,
  color: "var(--ink)",
  outline: "none",
  transition: "all 160ms",
  width: "100%",
  boxSizing: "border-box",
};

const focusStyle = (e: React.FocusEvent<HTMLInputElement>) => {
  e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
  e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.08)";
  e.currentTarget.style.background = "var(--paper)";
};

const blurStyle = (e: React.FocusEvent<HTMLInputElement>) => {
  e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
  e.currentTarget.style.boxShadow = "none";
  e.currentTarget.style.background = "oklch(1 0 0 / 0.6)";
};

export function ForceChangePasswordForm({ userName }: { userName: string }) {
  const [oldPassword, setOldPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setErr(null);

    if (!passwordSchema.safeParse(newPassword).success) {
      setErr(PASSWORD_MIN_MESSAGE);
      return;
    }
    if (newPassword === oldPassword) {
      setErr("新密码不能跟初始密码相同");
      return;
    }
    if (newPassword !== confirm) {
      setErr("两次输入的新密码不一致");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      // 改密成功 → 强制 signOut + 跳登录页 (清 JWT 里旧的 pmc flag)
      // 用 window.location.origin 拼绝对 URL, 不依赖 NEXTAUTH_URL 推断 base —
      // 修复: 生产 NEXTAUTH_URL 配错时, signOut 会把用户踢到 localhost (2026-05-15 复现)
      await signOut({ callbackUrl: `${window.location.origin}/login?changed=1` });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "改密失败");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* 账号展示 */}
      <div>
        <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 4 }}>账号</div>
        <div className="mono" style={{ fontSize: 13, color: "var(--ink)", padding: "8px 0" }}>{userName}</div>
      </div>

      {/* 初始密码 */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label htmlFor="cp-old" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2)" }}>
          初始密码
        </label>
        <input
          id="cp-old"
          type="password"
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          autoComplete="current-password"
          required
          style={inputStyle}
          onFocus={focusStyle}
          onBlur={blurStyle}
        />
      </div>

      {/* 新密码 */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label htmlFor="cp-new" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2)" }}>
          新密码 <span style={{ fontSize: 11, color: "var(--ink-3)", fontWeight: 400 }}>(≥ 8 位,含字母+数字)</span>
        </label>
        <input
          id="cp-new"
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
          required
          style={inputStyle}
          onFocus={focusStyle}
          onBlur={blurStyle}
        />
      </div>

      {/* 确认新密码 */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label htmlFor="cp-confirm" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2)" }}>
          再输入一次新密码
        </label>
        <input
          id="cp-confirm"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          required
          style={inputStyle}
          onFocus={focusStyle}
          onBlur={blurStyle}
        />
      </div>

      {err && (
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
          {err}
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          marginTop: 4,
          padding: "14px 24px",
          borderRadius: 999,
          border: 0,
          background: busy ? "var(--ink-3)" : "var(--ink)",
          color: "var(--paper)",
          fontFamily: "var(--font-sans)",
          fontSize: 14,
          fontWeight: 500,
          cursor: busy ? "wait" : "pointer",
          transition: "all 200ms",
          width: "100%",
        }}
      >
        {busy ? "提交中…" : "修改密码并重新登录"}
      </button>
    </form>
  );
}
