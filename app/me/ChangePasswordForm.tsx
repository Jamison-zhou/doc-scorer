"use client";

/**
 * ChangePasswordForm —— /me 改密码 (Client)
 *
 * 三字段:旧密码 + 新密码 + 确认新密码;前端校验 ≥ 6 + 两次相同;
 * POST /api/me/password。成功 flash + 清空字段。
 */

import * as React from "react";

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
      style={{
        background: "var(--panel)",
        border: "1px solid var(--line)",
        borderRadius: "var(--r-md)",
        padding: "20px 22px",
      }}
    >
      <h3
        style={{
          margin: 0,
          marginBottom: 14,
          fontSize: 14,
          fontWeight: 600,
          color: "var(--ink)",
        }}
      >
        修改密码
      </h3>

      <div className="field">
        <label htmlFor="me-old-pw">旧密码</label>
        <input
          id="me-old-pw"
          type="password"
          autoComplete="current-password"
          value={oldPw}
          onChange={(e) => setOldPw(e.target.value)}
          required
        />
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="me-new-pw">新密码</label>
          <input
            id="me-new-pw"
            type="password"
            autoComplete="new-password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            required
            minLength={6}
          />
          <span className="hint">至少 6 位</span>
        </div>
        <div className="field">
          <label htmlFor="me-confirm-pw">确认新密码</label>
          <input
            id="me-confirm-pw"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            minLength={6}
          />
        </div>
      </div>

      {err && (
        <div className="banner warn" style={{ marginTop: 8, fontSize: 12 }}>
          {err}
        </div>
      )}
      {ok && (
        <div
          className="banner info"
          style={{
            marginTop: 8,
            fontSize: 12,
            background: "var(--ok-soft)",
            borderColor: "oklch(0.85 0.05 150)",
            color: "var(--ok)",
          }}
        >
          ✓ 密码已修改 · 当前登录会话保留,下次登录请用新密码
        </div>
      )}

      <div style={{ marginTop: 16, display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button
          type="button"
          className="btn ghost"
          onClick={reset}
          disabled={busy}
        >
          清空
        </button>
        <button type="submit" className="btn primary" disabled={busy || !oldPw || !newPw || !confirm}>
          {busy ? "提交中…" : "保存新密码"}
        </button>
      </div>
    </form>
  );
}
