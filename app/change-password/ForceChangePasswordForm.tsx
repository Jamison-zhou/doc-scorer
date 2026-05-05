"use client";

/**
 * 强制改密表单 (Client Component)
 *
 * 改密成功后调 signOut 强制用户重新登录 (清掉 JWT 里的旧 password_must_change flag).
 */

import * as React from "react";
import { signOut } from "next-auth/react";

export function ForceChangePasswordForm({ userName }: { userName: string }) {
  const [oldPassword, setOldPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setErr(null);

    if (newPassword.length < 8) {
      setErr("新密码至少 8 位");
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
      await signOut({ callbackUrl: "/login?changed=1" });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "改密失败");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div style={{ marginBottom: 14 }}>
        <label style={{ display: "block", fontSize: 12, color: "var(--ink-3)", marginBottom: 4 }}>
          账号
        </label>
        <div className="mono" style={{ fontSize: 13, color: "var(--ink)" }}>{userName}</div>
      </div>

      <div className="field" style={{ marginBottom: 12 }}>
        <label style={{ display: "block", fontSize: 12, color: "var(--ink-3)", marginBottom: 4 }}>
          初始密码
        </label>
        <input
          type="password"
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          autoComplete="current-password"
          required
          style={{ width: "100%", padding: "8px 10px", border: "1px solid var(--line)", borderRadius: "var(--r)", background: "var(--panel-2)", color: "var(--ink)", fontSize: 13 }}
        />
      </div>
      <div className="field" style={{ marginBottom: 12 }}>
        <label style={{ display: "block", fontSize: 12, color: "var(--ink-3)", marginBottom: 4 }}>
          新密码 (≥ 8 位)
        </label>
        <input
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
          required
          style={{ width: "100%", padding: "8px 10px", border: "1px solid var(--line)", borderRadius: "var(--r)", background: "var(--panel-2)", color: "var(--ink)", fontSize: 13 }}
        />
      </div>
      <div className="field" style={{ marginBottom: 16 }}>
        <label style={{ display: "block", fontSize: 12, color: "var(--ink-3)", marginBottom: 4 }}>
          再输入一次新密码
        </label>
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          required
          style={{ width: "100%", padding: "8px 10px", border: "1px solid var(--line)", borderRadius: "var(--r)", background: "var(--panel-2)", color: "var(--ink)", fontSize: 13 }}
        />
      </div>

      {err && (
        <div className="banner warn" style={{ marginBottom: 14, padding: "8px 12px", borderRadius: "var(--r)", background: "color-mix(in oklch, var(--high) 8%, transparent)", border: "1px solid var(--high)", color: "var(--high)", fontSize: 12 }}>
          {err}
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="btn primary"
        style={{ width: "100%", padding: "10px 14px", fontSize: 13, fontWeight: 500 }}
      >
        {busy ? "提交中…" : "修改密码并重新登录"}
      </button>
    </form>
  );
}
