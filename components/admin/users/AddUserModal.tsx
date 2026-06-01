"use client";

import * as React from "react";
import type { Role } from "./userTableTypes";
import { buildAddUserPayload, getDefaultQuotaForRole } from "./userTableModalModel";
import { I } from "./UserTableIcons";
import { UserModalShell } from "./UserModalShell";

export function AddUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<Role>("presales");
  const [quota, setQuota] = React.useState<number | null>(getDefaultQuotaForRole("presales"));
  const [pw, setPw] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    setQuota(getDefaultQuotaForRole(role));
  }, [role]);

  async function submit(): Promise<void> {
    setErr(null);
    const payloadResult = buildAddUserPayload({ name, email, role, quota });
    if (!payloadResult.ok) {
      setErr(payloadResult.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadResult.payload),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as { initial_password?: string };
      onCreated();
      setPw(j.initial_password ?? "(管理员自填密码)");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "创建失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <UserModalShell title={pw ? "用户已创建" : "新增用户"} onClose={onClose}>
      {!pw ? (
        <>
          <div className="modal-body">
            <div className="field-row">
              <div className="field">
                <label>姓名</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="如 王栎安" />
              </div>
              <div className="field">
                <label>角色</label>
                <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  <option value="admin">管理员 (系统管理)</option>
                  <option value="director">产品总监 (全局只读)</option>
                  <option value="pm">PM (产品经理)</option>
                  <option value="presales">售前 (业务端)</option>
                </select>
                <span className="hint">不同角色默认权限可在 [角色权限管理] 页调整</span>
              </div>
            </div>
            <div className="field">
              <label>账号(邮箱)</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="someone@example.com" />
            </div>
            <div className="field">
              <label>每日检测配额</label>
              {quota === null ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="mono" style={{ fontSize: 13, padding: "6px 10px", border: "1px dashed var(--line)", borderRadius: "var(--r)", color: "var(--ink-3)" }}>无上限</span>
                  <button type="button" className="btn ghost sm" onClick={() => setQuota(20)}>改为有上限</button>
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input type="number" value={quota} onChange={(e) => setQuota(Number(e.target.value))} min={0} step={5} style={{ width: 100 }} />
                  <span className="muted-2 mono" style={{ fontSize: 12 }}>次/日</span>
                  <button type="button" className="btn ghost sm" onClick={() => setQuota(null)}>设无上限</button>
                </div>
              )}
              <span className="hint">售前默认 20 次/日。其他角色 (admin/director/pm) 默认无上限。</span>
            </div>
            {err && (
              <div className="banner warn" style={{ marginTop: 8 }}>
                {err}
              </div>
            )}
          </div>
          <div className="modal-foot" style={{ display: "flex", alignItems: "center", padding: "12px 22px", borderTop: "1px solid var(--line)", gap: 8 }}>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)", flex: 1 }}>系统会生成一次性临时密码,关闭后无法再看。</span>
            <button className="at-btn" type="button" onClick={onClose} style={{ padding: "8px 16px", fontSize: 13 }}>取消</button>
            <button className="at-btn at-btn-solid" type="button" disabled={submitting} onClick={submit} style={{ padding: "8px 16px", fontSize: 13 }}>
              {submitting ? "提交中…" : "创建并生成密码"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="modal-body">
            <div className="pw-card">
              <div>
                <div className="warn">一次性临时密码 · 关闭后无法再看</div>
                <div className="pw mono">{pw}</div>
              </div>
              <button className="btn" type="button" onClick={() => navigator.clipboard?.writeText(pw)}>
                {I.copy}
                复制
              </button>
            </div>
            <div className="muted" style={{ fontSize: 12.5 }}>
              请把账号 <b className="mono">{email}</b> 和上面这个临时密码一并发给用户。用户首次登录后必须修改密码。
            </div>
          </div>
          <div className="modal-foot" style={{ display: "flex", justifyContent: "flex-end", padding: "12px 22px", borderTop: "1px solid var(--line)" }}>
            <button className="at-btn at-btn-solid" type="button" onClick={onClose} style={{ padding: "8px 16px", fontSize: 13 }}>知道了</button>
          </div>
        </>
      )}
    </UserModalShell>
  );
}
