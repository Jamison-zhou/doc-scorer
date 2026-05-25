"use client";

import * as React from "react";
import { passwordSchema, PASSWORD_MIN_MESSAGE } from "@/lib/platform/passwordSchema";

export function ChangePasswordForm({ embedded = false }: { embedded?: boolean }) {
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
    if (!passwordSchema.safeParse(newPw).success) {
      setErr(PASSWORD_MIN_MESSAGE);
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

  const inputBlock = { display: "flex", flexDirection: "column" as const, gap: 6 };

  return (
    <form onSubmit={submit} className={embedded ? undefined : "at-card"} style={embedded ? undefined : { marginTop: 24 }}>
      {!embedded && (
        <div className="at-card-eyebrow" style={{ marginBottom: 16 }}>
          PASSWORD · 修改密码
        </div>
      )}

      <div style={{ ...inputBlock, marginBottom: 12 }}>
        <label htmlFor="me-old-pw" style={{ fontSize: 12.5, fontWeight: 500, color: "var(--ink-2)" }}>
          旧密码
        </label>
        <input
          id="me-old-pw"
          type="password"
          autoComplete="current-password"
          value={oldPw}
          onChange={(e) => setOldPw(e.target.value)}
          required
          className="at-input"
          style={{ borderRadius: 12, width: "100%", boxSizing: "border-box" }}
        />
      </div>

      <div className="me-pw-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
        <div style={inputBlock}>
          <label htmlFor="me-new-pw" style={{ fontSize: 12.5, fontWeight: 500, color: "var(--ink-2)" }}>
            新密码
          </label>
          <input
            id="me-new-pw"
            type="password"
            autoComplete="new-password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            required
            minLength={8}
            placeholder="至少 8 位,含字母+数字"
            className="at-input"
            style={{ borderRadius: 12, width: "100%", boxSizing: "border-box" }}
          />
        </div>
        <div style={inputBlock}>
          <label htmlFor="me-confirm-pw" style={{ fontSize: 12.5, fontWeight: 500, color: "var(--ink-2)" }}>
            确认新密码
          </label>
          <input
            id="me-confirm-pw"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            minLength={8}
            className="at-input"
            style={{ borderRadius: 12, width: "100%", boxSizing: "border-box" }}
          />
        </div>
      </div>

      {err && (
        <div className="me-alert" style={{ marginTop: 0, marginBottom: 12 }} role="alert">
          {err}
        </div>
      )}
      {ok && (
        <div
          style={{
            marginBottom: 12,
            padding: "9px 12px",
            fontSize: 12.5,
            background: "var(--ok-soft, oklch(0.94 0.04 165))",
            border: "1px solid oklch(0.85 0.05 150)",
            color: "var(--ok, oklch(0.50 0.07 175))",
            borderRadius: 8,
          }}
          role="status"
        >
          密码已修改,当前会话保留,下次登录请用新密码
        </div>
      )}

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" onClick={reset} disabled={busy} className="at-btn me-btn-press" style={{ fontSize: 13 }}>
          清空
        </button>
        <button
          type="submit"
          disabled={busy || !oldPw || !newPw || !confirm}
          className="at-btn at-btn-solid me-btn-press"
          style={{ fontSize: 13 }}
        >
          {busy ? "提交中…" : "保存新密码"}
        </button>
      </div>
    </form>
  );
}
