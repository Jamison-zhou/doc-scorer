"use client";

/**
 * UserDetailHeader —— 用户详情子页顶部"元信息卡"
 *
 * 包含:
 *   - 大头像 (mascot 配色)
 *   - 姓名 (h1) + 自己 chip + role pill
 *   - 元信息 4 行 (email / quota / 最近登录 / 创建时间) — 行内编辑配额 (onBlur PATCH)
 *   - 右侧操作:重置密码 → modal 显示临时密码;停用 → confirm + DELETE
 *   - SELF_GUARD:isMe 时所有可操作字段禁用
 *
 * 这是个 client 组件,直接调 /api/admin/users/* 改库,改完 router.refresh() 让 SSR 重拉。
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "./Avatar";

type Role =
  | "presales"
  | "product"
  | "product_new"
  | "region_pm"
  | "standards_pm"
  | "pm"
  | "director"
  | "admin";

interface UserData {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  role: Role;
  is_active: boolean;
  daily_quota: number | null;
  avatar_url?: string | null;
  last_login_at: Date | null;
  created_at: Date;
}

const ROLE_LABEL: Record<Role, string> = {
  admin: "管理员",
  director: "总监",
  pm: "PM",
  // legacy 已合并到 pm,保留以防显示
  product: "PM",
  product_new: "PM",
  region_pm: "PM",
  standards_pm: "PM",
  presales: "售前",
};

interface Props {
  user: UserData;
  isMe: boolean;
}

export function UserDetailHeader({ user, isMe }: Props) {
  const router = useRouter();
  const [quota, setQuota] = React.useState<number | null>(user.daily_quota);
  const [name, setName] = React.useState(user.name);
  const [showResetPw, setShowResetPw] = React.useState(false);
  const [tempPw, setTempPw] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => setQuota(user.daily_quota), [user.daily_quota]);
  React.useEffect(() => setName(user.name), [user.name]);

  async function patch(p: Partial<UserData>): Promise<void> {
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "更新失败");
    } finally {
      setBusy(false);
    }
  }

  async function deleteUser(): Promise<void> {
    if (isMe) return;
    if (!confirm(`确定停用 ${user.name} (${user.email}) ?\n用户将无法登录,数据保留。`)) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: "DELETE" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function resetPw(): Promise<void> {
    if (isMe) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/reset-password`, { method: "POST" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as { initial_password?: string };
      const pw = typeof j.initial_password === "string" ? j.initial_password : null;
      setTempPw(pw);
      setShowResetPw(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "重置失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div
        className="at-card"
        style={{
          display: "grid",
          gridTemplateColumns: "auto 1fr auto",
          gap: 18,
          alignItems: "flex-start",
          padding: "20px 22px",
        }}
      >
        {/* avatar */}
        <div style={{ paddingTop: 4 }}>
          <Avatar name={user.name} size={56} />
        </div>

        {/* meta */}
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 6 }}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => name !== user.name && name.trim() && patch({ name: name.trim() })}
              disabled={isMe}
              style={{
                fontSize: 20,
                fontWeight: 600,
                letterSpacing: "-0.01em",
                color: "var(--ink)",
                background: "transparent",
                border: "1px solid transparent",
                padding: "2px 6px",
                borderRadius: "var(--r)",
                outline: "none",
                width: "auto",
                minWidth: 120,
              }}
              onFocus={(e) => (e.currentTarget.style.borderColor = "var(--line)")}
              onMouseLeave={(e) => {
                if (document.activeElement !== e.currentTarget) {
                  e.currentTarget.style.borderColor = "transparent";
                }
              }}
            />
            {isMe && <span className="self-tag">自己</span>}
            <span className={`role-pill ${user.role}`}>
              <span className="d" />
              {ROLE_LABEL[user.role]}
            </span>
            <span className={`badge ${user.is_active ? "ok" : "queue"}`} style={{ marginLeft: 4 }}>
              <span className="d" />
              {user.is_active ? "启用中" : "已停用"}
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "auto auto auto auto", columnGap: 28, rowGap: 8, fontSize: 12.5, marginTop: 12 }}>
            <Field k="邮箱">
              <span className="mono">{user.email ?? user.phone ?? "(无)"}</span>
            </Field>
            <Field k="每日配额">
              {quota === null ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span className="mono" style={{ color: "var(--ok)", fontSize: 12 }}>无上限</span>
                  <button type="button" className="btn ghost sm" onClick={() => { setQuota(20); patch({ daily_quota: 20 }); }} style={{ fontSize: 10 }}>设上限</button>
                </span>
              ) : (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="number"
                    className="qn mono"
                    value={quota}
                    step={50}
                    min={0}
                    onChange={(e) => setQuota(Number(e.target.value))}
                    onBlur={() => quota !== user.daily_quota && quota !== null && Number.isFinite(quota) && patch({ daily_quota: quota })}
                    style={{ width: 70, textAlign: "right" }}
                  />
                  <span className="muted-2 mono" style={{ fontSize: 11 }}>/日</span>
                  <button type="button" className="btn ghost sm" onClick={() => { setQuota(null); patch({ daily_quota: null }); }} style={{ fontSize: 10 }}>无上限</button>
                </span>
              )}
            </Field>
            <Field k="最近登录">
              <span className="mono">{user.last_login_at ? fmtFull(user.last_login_at) : "从未登录"}</span>
            </Field>
            <Field k="创建时间">
              <span className="mono">{fmtFull(user.created_at)}</span>
            </Field>
          </div>

          {err && (
            <div className="banner warn" style={{ marginTop: 10, fontSize: 11.5 }}>
              {err}
            </div>
          )}
        </div>

        {/* actions */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "stretch" }}>
          <button
            className="at-btn"
            type="button"
            disabled={isMe || busy}
            onClick={resetPw}
            title={isMe ? "不能重置自己的密码" : "生成临时密码"}
            style={isMe ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
          >
            重置密码
          </button>
          <button
            className="at-btn"
            type="button"
            disabled={isMe || busy || !user.is_active}
            onClick={() => patch({ is_active: !user.is_active })}
          >
            {user.is_active ? "停用账号" : "重新启用"}
          </button>
          <button
            className="at-btn"
            type="button"
            disabled={isMe || busy || !user.is_active}
            onClick={deleteUser}
            style={isMe || !user.is_active ? { opacity: 0.4, cursor: "not-allowed" } : { color: "var(--terra)", borderColor: "var(--terra-soft)" }}
          >
            标记删除(可恢复)
          </button>
        </div>
      </div>

      {showResetPw && tempPw && (
        <ResetPwOverlay user={user} pw={tempPw} onClose={() => { setShowResetPw(false); setTempPw(null); }} />
      )}
      {showResetPw && !tempPw && (
        <div className="banner ok" style={{ marginTop: 12 }}>
          密码已重置，活跃会话已失效。请联系系统管理员获取初始密码。
          <button type="button" className="at-btn" style={{ marginLeft: 12 }} onClick={() => setShowResetPw(false)}>
            知道了
          </button>
        </div>
      )}
    </>
  );
}

function Field({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 10.5, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>
        {k}
      </div>
      <div style={{ display: "flex", alignItems: "center", color: "var(--ink)" }}>
        {children}
      </div>
    </div>
  );
}

function ResetPwOverlay({ user, pw, onClose }: { user: UserData; pw: string; onClose: () => void }) {
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.20 0.02 260 / 0.32)",
        display: "grid",
        placeItems: "center",
        zIndex: 100,
        padding: "40px 20px",
      }}
    >
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>重置密码 · {user.name}</h3>
        </div>
        <div className="modal-body">
          <div className="pw-card">
            <div>
              <div className="warn" style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-3)", marginBottom: 4 }}>
                已重置为默认密码
              </div>
              <div className="pw mono" style={{ letterSpacing: "0.08em" }}>{pw}</div>
            </div>
            <button className="at-btn" type="button" onClick={() => navigator.clipboard?.writeText(pw)}>
              复制
            </button>
          </div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            旧密码已立即失效。请把默认密码告知 <b className="mono">{user.email}</b>，用户登录后将被强制修改。
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button className="at-btn at-btn-solid" type="button" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  );
}

function fmtFull(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
