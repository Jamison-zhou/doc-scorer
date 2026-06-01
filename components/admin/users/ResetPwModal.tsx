"use client";

import * as React from "react";
import type { UserRow } from "./userTableTypes";
import { I } from "./UserTableIcons";
import { UserModalShell } from "./UserModalShell";

export function ResetPwModal({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const [done, setDone] = React.useState(false);
  const [initialPw, setInitialPw] = React.useState<string | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let aborted = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/users/${user.id}/reset-password`, { method: "POST" });
        const j = (await res.json().catch(() => ({}))) as {
          message?: string;
          initial_password?: string;
        };
        if (!res.ok) {
          throw new Error(j.message ?? `HTTP ${res.status}`);
        }
        if (!aborted) {
          setInitialPw(typeof j.initial_password === "string" ? j.initial_password : null);
          setDone(true);
        }
      } catch (e) {
        if (!aborted) setErr(e instanceof Error ? e.message : "重置失败");
      } finally {
        if (!aborted) setLoading(false);
      }
    })();
    return () => { aborted = true; };
  }, [user.id]);

  return (
    <UserModalShell title={`重置密码 · ${user.name}`} onClose={onClose}>
      <div className="modal-body">
        {loading && <div className="muted">重置中…</div>}
        {err && <div className="banner warn">{err}</div>}
        {done && (
          <>
            {initialPw ? (
              <div className="pw-card" style={{ background: "var(--paper-2)", borderColor: "var(--line)" }}>
                <div>
                  <div style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-3)", marginBottom: 4 }}>
                    一次性初始密码 (请立即复制)
                  </div>
                  <div className="pw mono" style={{ letterSpacing: "0.08em" }}>{initialPw}</div>
                </div>
                <button className="btn" type="button" onClick={() => navigator.clipboard?.writeText(initialPw)}>
                  {I.copy}
                  复制
                </button>
              </div>
            ) : (
              <div className="muted" style={{ fontSize: 13 }}>
                密码已重置。请联系系统管理员获取初始密码。
              </div>
            )}
            <div className="muted" style={{ fontSize: 12.5 }}>
              旧密码与活跃会话已立即失效。请把新密码告知 <b className="mono">{user.email}</b>，用户登录后将被强制修改。
            </div>
          </>
        )}
      </div>
      <div className="modal-foot" style={{ display: "flex", justifyContent: "flex-end", padding: "12px 22px", borderTop: "1px solid var(--line)" }}>
        <button className="at-btn at-btn-solid" type="button" onClick={onClose} style={{ padding: "8px 16px", fontSize: 13 }}>知道了</button>
      </div>
    </UserModalShell>
  );
}
