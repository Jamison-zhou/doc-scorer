"use client";

/**
 * ChangePasswordForm —— /me 改密码 (Client)
 *
 * 三字段:旧密码 + 新密码 + 确认新密码;前端校验 ≥ 6 + 两次相同;
 * POST /api/me/password。成功 flash + 清空字段。
 */

import * as React from "react";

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

export function ChangePasswordForm() {
  const [oldPw, setOldPw] = React.useState("");
  const [newPw, setNewPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [ok, setOk] = React.useState(false);

  React.useEffect(() => {
    if (!ok) return;
    const t = setTimeout(() => setOk(false), 3000);
    return () => clearTimeout(t);
  }, [ok]);

  function reset() {
    setOldPw("");
    setNewPw("");
    setConfirm("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (newPw.length < 6) {
      setErr("新密码至少 6 位");
      return;
    }
    if (newPw !== confirm) {
      setErr("两次输入的新密码不一致");
      return;
    }
    if (newPw === oldPw) {
      setErr("新密码不能和旧密码相同");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldPassword: oldPw, newPassword: newPw }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      setOk(true);
      reset();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "修改失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="at-card"
      style={{ marginTop: 24 }}
    >
      <div
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 10.5,
          letterSpacing: "0.22em",
          textTransform: "uppercase",
          color: "var(--ink-3)",
          fontWeight: 600,
          marginBottom: 16,
        }}
      >
        修改密码
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
        <label htmlFor="me-old-pw" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2)" }}>旧密码</label>
        <input
          id="me-old-pw"
          type="password"
          autoComplete="current-password"
          value={oldPw}
          onChange={(e) => setOldPw(e.target.value)}
          required
          style={inputStyle}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
            e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.08)";
            e.currentTarget.style.background = "var(--paper)";
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
            e.currentTarget.style.boxShadow = "none";
            e.currentTarget.style.background = "oklch(1 0 0 / 0.6)";
          }}
        />
      </div>

      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
          <label htmlFor="me-new-pw" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2)" }}>新密码</label>
          <input
            id="me-new-pw"
            type="password"
            autoComplete="new-password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            required
            minLength={6}
            placeholder="至少 6 位"
            style={inputStyle}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
              e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.08)";
              e.currentTarget.style.background = "var(--paper)";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
              e.currentTarget.style.boxShadow = "none";
              e.currentTarget.style.background = "oklch(1 0 0 / 0.6)";
            }}
          />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
          <label htmlFor="me-confirm-pw" style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-2)" }}>确认新密码</label>
          <input
            id="me-confirm-pw"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            minLength={6}
            style={inputStyle}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "var(--terra, oklch(0.55 0.16 35))";
              e.currentTarget.style.boxShadow = "0 0 0 4px oklch(0.55 0.16 35 / 0.08)";
              e.currentTarget.style.background = "var(--paper)";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "var(--line, oklch(0.86 0.018 75))";
              e.currentTarget.style.boxShadow = "none";
              e.currentTarget.style.background = "oklch(1 0 0 / 0.6)";
            }}
          />
        </div>
      </div>

      {err && (
        <div
          style={{
            marginBottom: 12,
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
      {ok && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 14px",
            fontSize: 13,
            background: "var(--ok-soft, oklch(0.94 0.04 165))",
            border: "1px solid oklch(0.85 0.05 150)",
            color: "var(--ok, oklch(0.50 0.07 175))",
            borderRadius: 10,
          }}
          role="status"
        >
          ✓ 密码已修改 · 当前登录会话保留,下次登录请用新密码
        </div>
      )}

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button
          type="button"
          onClick={reset}
          disabled={busy}
          style={{
            padding: "10px 20px",
            borderRadius: 999,
            border: "1px solid var(--line)",
            background: "oklch(1 0 0 / 0.6)",
            color: "var(--ink-2)",
            fontSize: 13,
            fontWeight: 500,
            cursor: busy ? "wait" : "pointer",
            transition: "all 200ms",
          }}
        >
          清空
        </button>
        <button
          type="submit"
          disabled={busy || !oldPw || !newPw || !confirm}
          style={{
            padding: "10px 20px",
            borderRadius: 999,
            border: 0,
            background: busy || !oldPw || !newPw || !confirm ? "var(--ink-3)" : "var(--ink)",
            color: "var(--paper)",
            fontSize: 13,
            fontWeight: 500,
            cursor: busy || !oldPw || !newPw || !confirm ? "not-allowed" : "pointer",
            transition: "all 200ms",
          }}
        >
          {busy ? "提交中…" : "保存新密码"}
        </button>
      </div>
    </form>
  );
}
