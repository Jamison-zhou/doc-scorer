"use client";

/**
 * UserTable —— /admin/users 列表 + 操作 (P4 Phase 1 重写)
 *
 * 设计基线:Claude design handoff 的 P-2 用户管理。
 *   - 顶部 page-head:标题 + 副标题统计 + 右侧 [批量导入 CSV] [+ 添加用户]
 *   - filter-bar:搜索 input + 角色 4 chip + 状态 3 chip,每 chip 带 mono 计数
 *   - table:6 列(姓名+账号合并 / 角色 select / 配额 input / 状态 toggle / 最近登录 / 操作 icon)
 *   - SELF GUARD:isMe row 高亮 .self,select/toggle/删除 按钮 disabled,显示"自己"chip
 *   - selected row:点行高亮 .selected,row-acts 强制可见
 *   - 内置 3 modal(AddUser / CsvImport / ResetPw),用 design 的 modal token,无重复"取消"按钮
 *   - 底部 footnote:3 行帮助文字
 *
 * 数据流:
 *   - SWR `/api/admin/users` + initial = SSR 数据
 *   - 每次操作后 mutate() 重拉
 *   - SELF_GUARD 服务端二次校验,前端只是 UX
 */

import * as React from "react";
import Link from "next/link";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { Avatar } from "./Avatar";
import { useModalShortcuts } from "@/components/ui/useModalShortcuts";

// RBAC: 8 角色 union (跟 Prisma Role enum 对齐, 含 4 个 legacy)
type Role =
  | "presales"
  | "product"
  | "product_new"
  | "region_pm"
  | "standards_pm"
  | "pm"
  | "director"
  | "admin";

interface UserRow {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  role: Role;
  avatar_url?: string | null;
  is_active: boolean;
  daily_quota: number | null; // null = 无上限 (admin/director/pm); 售前默认 20
  last_login_at: Date | string | null;
  created_at: Date | string;
  // D 聚合(可选 — 列表 SSR 写,详情/SWR 不带也没事)
  runs_30d?: number;
  last_run_at?: string | null;
}

interface UsersResp {
  users: UserRow[];
}

interface Props {
  initial: UserRow[];
  currentUserId: string;
}

const ROLE_LABEL: Record<Role, string> = {
  admin: "管理员",
  director: "总监",
  pm: "PM",
  // legacy (用户已被迁到 pm,保留以防显示)
  product: "PM",
  product_new: "PM",
  region_pm: "PM",
  standards_pm: "PM",
  presales: "售前",
};

/* ============ icons (inline svg) ============ */
const Ico = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg
    className="icn"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);
const I = {
  upload: <Ico d='<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>' />,
  plus:   <Ico d='<path d="M12 5v14M5 12h14"/>' />,
  key:    <Ico d='<circle cx="7.5" cy="14.5" r="3"/><path d="m10 12 9-9 2 2-2 2 1 1-1 1-1-1-1 1-1-1-1 1"/>' />,
  trash:  <Ico d='<path d="M4 7h16"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M6 7v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7"/><path d="M10 11v6M14 11v6"/>' />,
  copy:   <Ico d='<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>' />,
  x:      <Ico d='<path d="M6 6l12 12M6 18 18 6"/>' />,
};

/* ============ tiny toast ============ */
function useFlash(): [string | null, (msg: string) => void] {
  const [msg, setMsg] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(t);
  }, [msg]);
  return [msg, setMsg];
}

/* ============================================================
   Main UserTable
   ============================================================ */
export function UserTable({ initial, currentUserId }: Props) {
  const { data, mutate } = useSWR<UsersResp>("/api/admin/users", swrFetcher, {
    fallbackData: { users: initial },
    revalidateOnFocus: false,
  });
  const users = data?.users ?? initial;

  const [q, setQ] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<"all" | Role>("all");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "disabled">("all");
  const [selected, setSelected] = React.useState<string | null>(null);

  const [showAdd, setShowAdd] = React.useState(false);
  const [showCsv, setShowCsv] = React.useState(false);
  const [resetUser, setResetUser] = React.useState<UserRow | null>(null);
  const [flash, setFlash] = useFlash();

  const counts = React.useMemo(() => {
    const c: Record<string, number> = {
      all: users.length,
      admin: 0,
      product: 0,
      product_new: 0,
      region_pm: 0,
      standards_pm: 0,
      director: 0,
      presales: 0,
      active: 0,
      disabled: 0,
    };
    users.forEach((u) => {
      c[u.role] = (c[u.role] ?? 0) + 1;
      if (u.is_active) c.active = (c.active ?? 0) + 1;
      else c.disabled = (c.disabled ?? 0) + 1;
    });
    return c;
  }, [users]);

  const filtered = users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (statusFilter === "active" && !u.is_active) return false;
    if (statusFilter === "disabled" && u.is_active) return false;
    if (q) {
      const k = q.toLowerCase();
      const inName = u.name.toLowerCase().includes(k);
      const inEmail = (u.email ?? "").toLowerCase().includes(k);
      if (!inName && !inEmail) return false;
    }
    return true;
  });

  /* ---- API helpers ---- */
  async function patchUser(id: string, patch: Partial<UserRow>): Promise<void> {
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      await mutate();
    } catch (e) {
      setFlash(e instanceof Error ? e.message : "更新失败");
    }
  }
  async function deleteUser(u: UserRow): Promise<void> {
    if (!confirm(`确定停用 ${u.name} (${u.email}) ?\n用户将无法登录,但数据保留(可后续恢复)。`)) return;
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      await mutate();
      setFlash("已停用");
    } catch (e) {
      setFlash(e instanceof Error ? e.message : "操作失败");
    }
  }

  return (
    <div className="page">
      {/* KPI strip */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, marginBottom: 22 }}>
        {[
          { k: "总账号", v: String(counts.all), unit: "人", color: "var(--ink)" },
          { k: "启用中", v: String(counts.active), unit: "个", color: "var(--sage)" },
          { k: "管理员", v: String(counts.admin ?? 0), unit: "个", color: "var(--ink)" },
          { k: "PM", v: String(counts.pm ?? 0), unit: "个", color: "var(--ink)" },
          { k: "售前", v: String(counts.presales ?? 0), unit: "个", color: "var(--terra)" },
        ].map((kpi) => (
          <div key={kpi.k} className="at-card" style={{ padding: "18px 22px" }}>
            <div className="at-card-eyebrow">{kpi.k}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 48, fontWeight: 400, lineHeight: 1, letterSpacing: "-0.03em", color: kpi.color, marginTop: 6 }}>
              {kpi.v}
            </div>
            <div className="mono" style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 4 }}>{kpi.unit}</div>
          </div>
        ))}
      </section>

      {/* page-head */}
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>USERS · 用户管理</span>
          </div>
          <h1 className="at-h2" style={{ fontSize: 28 }}>
            账号与权限
          </h1>
        </div>
        <div className="flex gap8">
          <button className="at-btn" type="button" onClick={() => setShowCsv(true)}>
            <span className="icn">{I.upload}</span>
            批量导入 CSV
          </button>
          <button className="at-btn at-btn-solid" type="button" onClick={() => setShowAdd(true)}>
            <span className="icn">{I.plus}</span>
            新增用户
          </button>
        </div>
      </div>

      {/* filter-bar */}
      <div className="filter-bar" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <input
          className="at-input"
          style={{ flexBasis: 240, fontSize: 13 }}
          placeholder="按姓名 / 邮箱搜索"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <span style={{ width: 1, height: 18, background: "var(--line)", flexShrink: 0 }} />
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)", letterSpacing: "0.08em" }}>角色</span>
        <ChipRow>
          <Chip on={roleFilter === "all"} onClick={() => setRoleFilter("all")} label="全部" n={counts.all} />
          <Chip on={roleFilter === "admin"} onClick={() => setRoleFilter("admin")} label="管理员" n={counts.admin ?? 0} />
          <Chip on={roleFilter === "director"} onClick={() => setRoleFilter("director")} label="总监" n={counts.director ?? 0} />
          <Chip on={roleFilter === "pm"} onClick={() => setRoleFilter("pm")} label="PM" n={counts.pm ?? 0} />
          <Chip on={roleFilter === "presales"} onClick={() => setRoleFilter("presales")} label="售前" n={counts.presales ?? 0} />
        </ChipRow>
        <span style={{ width: 1, height: 18, background: "var(--line)", flexShrink: 0 }} />
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)", letterSpacing: "0.08em" }}>状态</span>
        <ChipRow>
          <Chip on={statusFilter === "all"} onClick={() => setStatusFilter("all")} label="全部" n={counts.all} />
          <Chip on={statusFilter === "active"} onClick={() => setStatusFilter("active")} label="启用" n={counts.active} />
          <Chip on={statusFilter === "disabled"} onClick={() => setStatusFilter("disabled")} label="停用" n={counts.disabled} />
        </ChipRow>
        <span className="spacer" style={{ flex: 1 }} />
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>{filtered.length} / {counts.all}</span>
      </div>

      {/* table */}
      <div className="at-card" style={{ padding: 0, overflow: "hidden" }}>
        <table className="at-tbl tbl">
          <thead>
            <tr>
              <th style={{ width: "26%" }}>姓名 · 账号</th>
              <th style={{ width: "14%" }}>角色</th>
              <th style={{ width: "14%" }}>每日检测配额</th>
              <th style={{ width: "16%" }}>状态</th>
              <th style={{ width: "16%" }} className="sortable sorted">最近登录<span className="s">↓</span></th>
              <th style={{ width: "14%", textAlign: "right" }}> </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <UserRowView
                key={u.id}
                user={u}
                isMe={u.id === currentUserId}
                isSelected={selected === u.id}
                onSelect={() => setSelected(u.id)}
                onPatch={(p) => patchUser(u.id, p)}
                onResetPassword={() => setResetUser(u)}
                onDelete={() => deleteUser(u)}
              />
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "var(--ink-3)", padding: "32px 8px" }}>
                  没有符合筛选条件的用户。
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="tbl-foot" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 16px", borderTop: "1px solid var(--line)", fontSize: 12, color: "var(--ink-3)" }}>
          <span>共 <b className="tnum" style={{ color: "var(--ink-2)" }}>{filtered.length}</b> 人 · 当前选中 <b className="tnum" style={{ color: "var(--ink-2)" }}>{selected ? 1 : 0}</b> 行</span>
          <span style={{ display: "flex", gap: 4 }}>
            <button className="pg x" type="button">‹</button>
            <button className="pg on" type="button">1</button>
            <button className="pg x" type="button">›</button>
          </span>
        </div>
      </div>

      {/* footnote */}
      <div className="mono" style={{ fontSize: 11, marginTop: 14, lineHeight: 1.8, color: "var(--ink-3)" }}>
        · 角色 / 配额修改后立即生效。<br />
        · 删除 = 标记为停用(可恢复);用户无法登录但历史日志保留。<br />
        · 当前登录账号自己的 角色 / 状态 / 删除 已锁定,避免误把自己锁出管理后台。
      </div>

      {showAdd && (
        <AddUserModal
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            void mutate();
          }}
        />
      )}
      {showCsv && (
        <CsvImportModal
          onClose={() => setShowCsv(false)}
          onDone={() => void mutate()}
        />
      )}
      {resetUser && (
        <ResetPwModal user={resetUser} onClose={() => setResetUser(null)} />
      )}

      {flash && <FlashToast msg={flash} />}
    </div>
  );
}

/* ============================================================
   Row
   ============================================================ */
interface RowProps {
  user: UserRow;
  isMe: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onPatch: (patch: Partial<UserRow>) => void;
  onResetPassword: () => void;
  onDelete: () => void;
}

function UserRowView({ user, isMe, isSelected, onSelect, onPatch, onResetPassword, onDelete }: RowProps) {
  // null = 无上限. UI 用 -1 表示 null,方便 number input
  const [quotaLocal, setQuotaLocal] = React.useState<number | null>(user.daily_quota);
  React.useEffect(() => setQuotaLocal(user.daily_quota), [user.daily_quota]);
  const isUnlimited = quotaLocal === null;

  return (
    <tr
      className={`${isSelected ? "selected" : ""} ${isMe ? "self" : ""}`}
      onClick={onSelect}
    >
      <td>
        <div className="cell-name">
          <Avatar name={user.name} avatarUrl={user.avatar_url} />
          <div className="nm">
            <b>
              <Link
                href={`/admin/users/${user.id}`}
                style={{ color: "inherit", textDecoration: "none" }}
                onClick={(e) => e.stopPropagation()}
                title="查看用户详情"
              >
                {user.name}
              </Link>
              {isMe && <span className="self-tag">自己</span>}
            </b>
            <small>
              {user.email ?? user.phone ?? "—"}
              {(user.runs_30d ?? 0) > 0 && (
                <>
                  <span style={{ color: "var(--ink-4)", margin: "0 5px" }}>·</span>
                  <span style={{ color: "var(--ink-3)" }}>
                    近 30 天 <b style={{ color: "var(--ink-2)" }}>{user.runs_30d}</b> 次检测
                  </span>
                  {user.last_run_at && (
                    <>
                      <span style={{ color: "var(--ink-4)", margin: "0 5px" }}>·</span>
                      <span style={{ color: "var(--ink-3)" }}>
                        上次检测 {formatRelative(user.last_run_at)}
                      </span>
                    </>
                  )}
                </>
              )}
            </small>
          </div>
        </div>
      </td>
      <td>
        <select
          className="role-sel"
          // legacy 角色 (product / product_new / region_pm / standards_pm) 已合并到 pm,
          // 显示时映射成 pm 让 select 正确高亮 PM 选项, 不再 fallback 到首项 admin
          value={
            user.role === "product" ||
            user.role === "product_new" ||
            user.role === "region_pm" ||
            user.role === "standards_pm"
              ? "pm"
              : user.role
          }
          disabled={isMe}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onPatch({ role: e.target.value as Role })}
        >
          <option value="admin">管理员</option>
          <option value="director">总监</option>
          <option value="pm">PM</option>
          <option value="presales">售前</option>
        </select>
      </td>
      <td onClick={(e) => e.stopPropagation()}>
        {isUnlimited ? (
          <button
            type="button"
            className="muted-2 mono"
            style={{ fontSize: 11, padding: "2px 8px", border: "1px dashed var(--line)", borderRadius: 4, background: "transparent", cursor: "pointer" }}
            title="点击设置上限"
            onClick={() => {
              setQuotaLocal(20);
              onPatch({ daily_quota: 20 });
            }}
          >
            无上限
          </button>
        ) : (
          <>
            <input
              type="number"
              className="qn mono"
              value={quotaLocal ?? 0}
              step={50}
              min={0}
              onChange={(e) => setQuotaLocal(Number(e.target.value))}
              onBlur={() => {
                if (quotaLocal !== user.daily_quota && quotaLocal !== null && Number.isFinite(quotaLocal)) {
                  onPatch({ daily_quota: quotaLocal });
                }
              }}
            />
            <span className="muted-2 mono" style={{ fontSize: 11, marginLeft: 4 }}>/日</span>
            <button
              type="button"
              className="muted-2"
              style={{ fontSize: 10, marginLeft: 6, padding: 0, border: "none", background: "transparent", color: "var(--ink-3)", cursor: "pointer", textDecoration: "underline" }}
              title="设置为无上限"
              onClick={() => {
                setQuotaLocal(null);
                onPatch({ daily_quota: null });
              }}
            >
              设无上限
            </button>
          </>
        )}
      </td>
      <td>
        <div className="status-cell" onClick={(e) => e.stopPropagation()}>
          <button
            className={`toggle ${user.is_active ? "on" : ""} ${isMe ? "disabled" : ""}`}
            disabled={isMe}
            onClick={() => !isMe && onPatch({ is_active: !user.is_active })}
            aria-label={user.is_active ? "已启用" : "已停用"}
            type="button"
          />
          <span className={`lbl ${user.is_active ? "on" : "off"}`}>
            {user.is_active ? "启用" : "停用"}
          </span>
        </div>
      </td>
      <td className="mono-cell">
        {user.last_login_at ? (
          formatRelative(user.last_login_at)
        ) : (
          <span className="muted-2">从未登录</span>
        )}
      </td>
      <td>
        <div className="row-acts" onClick={(e) => e.stopPropagation()}>
          <button
            className="ic"
            type="button"
            title="重置密码"
            onClick={onResetPassword}
            disabled={isMe}
            style={isMe ? { opacity: 0.35, cursor: "not-allowed" } : undefined}
          >
            {I.key}
          </button>
          <button
            className="ic danger"
            type="button"
            title={isMe ? "不能删除自己" : "删除(标记停用,可恢复)"}
            disabled={isMe || !user.is_active}
            onClick={onDelete}
            style={isMe || !user.is_active ? { opacity: 0.35, cursor: "not-allowed" } : undefined}
          >
            {I.trash}
          </button>
        </div>
      </td>
    </tr>
  );
}

function formatRelative(when: Date | string): string {
  const d = typeof when === "string" ? new Date(when) : when;
  const now = Date.now();
  const diff = (now - d.getTime()) / 1000;
  if (diff < 60) return "刚刚";
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  const yest = new Date(today.getTime() - 86400000);
  const isYest = d.toDateString() === yest.toDateString();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (isToday) return `今天 ${hh}:${mm}`;
  if (isYest) return `昨天 ${hh}:${mm}`;
  if (diff < 30 * 86400) return `${Math.floor(diff / 86400)} 天前`;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ============================================================
   Chip + ChipRow
   ============================================================ */
function ChipRow({ children }: { children: React.ReactNode }) {
  return <div className="chip-row">{children}</div>;
}
function Chip({ on, label, n, onClick }: { on: boolean; label: string; n: number; onClick: () => void }) {
  return (
    <button type="button" className={`chip ${on ? "on" : ""}`} onClick={onClick}>
      {label}
      <span className="n tnum">{n}</span>
    </button>
  );
}

/* ============================================================
   Modal shell (与设计 docscore-admin.css 对齐,无 components/ui/Modal 的多余 cancel footer 问题)
   ============================================================ */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const containerRef = useModalShortcuts<HTMLDivElement>({ open: true, onClose });
  return (
    <div
      className="modal-mask"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 100, background: "oklch(0.20 0.02 260 / 0.32)", display: "grid", placeItems: "center", padding: "40px 20px" }}
    >
      <div ref={containerRef} className="at-card modal" onClick={(e) => e.stopPropagation()} style={{ minWidth: 420, maxWidth: 560, width: "100%", padding: 0 }}>
        <div className="modal-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 22px", borderBottom: "1px solid var(--line)" }}>
          <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: 20 }}>{title}</h3>
          <button className="at-btn" type="button" onClick={onClose} style={{ padding: "6px 10px", fontSize: 12 }}>
            {I.x}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ============================================================
   AddUserModal — 两 stage:表单 → 临时密码
   ============================================================ */
function AddUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<Role>("presales");
  // 默认: presales = 20, 其他 = null (无上限)
  const [quota, setQuota] = React.useState<number | null>(role === "presales" ? 20 : null);
  // role 切换时同步默认配额 (用户没改过的情况下)
  React.useEffect(() => {
    setQuota(role === "presales" ? 20 : null);
  }, [role]);
  const [pw, setPw] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function submit(): Promise<void> {
    setErr(null);
    if (!name.trim() || !email.includes("@")) {
      setErr("请填写有效的姓名和邮箱");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), name: name.trim(), role, daily_quota: quota }), // null = 无上限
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
    <Modal title={pw ? "用户已创建" : "新增用户"} onClose={onClose}>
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
    </Modal>
  );
}

/* ============================================================
   CsvImportModal — pick → result
   ============================================================ */
interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: { line: number; message: string }[];
}

function CsvImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [file, setFile] = React.useState<File | null>(null);
  const [result, setResult] = React.useState<ImportResult | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function submit(): Promise<void> {
    if (!file) return;
    setErr(null);
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/users/import-csv", { method: "POST", body: form });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as ImportResult;
      setResult(j);
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "导入失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="批量导入 · CSV" onClose={onClose}>
      {!result ? (
        <>
          <div className="modal-body">
            <div className="banner info" style={{ marginBottom: 14, alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <b>CSV 表头格式</b>
                <div className="mono" style={{ marginTop: 4, fontSize: 11.5 }}>
                  email, name, role[, daily_quota]
                </div>
                <div className="muted-2" style={{ marginTop: 4, fontSize: 11 }}>
                  即:邮箱、姓名、角色,daily_quota(每日配额,可选)
                </div>
                <div style={{ marginTop: 8 }}>
                  <a
                    href="/api/admin/users/import-csv/template"
                    download="users-template.csv"
                    style={{
                      fontSize: 11.5,
                      color: "var(--ink)",
                      textDecoration: "underline",
                      cursor: "pointer",
                    }}
                  >
                    📥 下载模板.csv (含表头 + 示例行)
                  </a>
                </div>
              </div>
            </div>
            <div
              style={{
                border: "1.5px dashed var(--line-strong)",
                borderRadius: "var(--r-md)",
                padding: "28px 16px",
                textAlign: "center",
                color: "var(--ink-3)",
                background: "var(--panel-2)",
              }}
            >
              <div style={{ marginBottom: 8 }}>
                <span className="icn" style={{ width: 22, height: 22 }}>{I.upload}</span>
              </div>
              {file ? (
                <div style={{ fontSize: 13, color: "var(--ink-2)" }}>
                  已选:<b className="mono">{file.name}</b>(<span className="mono">{(file.size / 1024).toFixed(1)} KB</span>)
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 13, color: "var(--ink-2)" }}>
                    把 .csv 拖到这里 或{" "}
                    <label style={{ color: "var(--ink)", textDecoration: "underline", cursor: "pointer" }}>
                      选择文件
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        style={{ display: "none" }}
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>
                  <div style={{ fontSize: 11.5, marginTop: 4 }}>UTF-8,最大 1MB</div>
                </>
              )}
            </div>
            {err && (
              <div className="banner warn" style={{ marginTop: 8 }}>
                {err}
              </div>
            )}
          </div>
          <div className="modal-foot" style={{ display: "flex", alignItems: "center", padding: "12px 22px", borderTop: "1px solid var(--line)", gap: 8 }}>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)", flex: 1 }}>邮箱相同会更新已有用户的姓名 / 角色 / 配额。</span>
            <button className="at-btn" type="button" onClick={onClose} style={{ padding: "8px 16px", fontSize: 13 }}>取消</button>
            <button className="at-btn at-btn-solid" type="button" disabled={!file || submitting} onClick={submit} style={{ padding: "8px 16px", fontSize: 13 }}>
              {submitting ? "导入中…" : "开始导入"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="modal-body">
            <div className="csv-stats">
              <div className="csv-stat"><div className="n tnum">{result.created}</div><div className="l">新增</div></div>
              <div className="csv-stat"><div className="n tnum">{result.updated}</div><div className="l">更新</div></div>
              <div className="csv-stat"><div className="n tnum">{result.skipped}</div><div className="l">跳过</div></div>
              <div className={`csv-stat ${result.errors.length > 0 ? "err" : ""}`}>
                <div className="n tnum">{result.errors.length}</div>
                <div className="l">失败</div>
              </div>
            </div>
            {result.errors.length > 0 && (
              <>
                <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 6 }}>
                  错误明细(已跳过这些行,其他行已写入)
                </div>
                <div className="csv-errors">
                  {result.errors.slice(0, 20).map((e, i) => (
                    <div key={i}>
                      <span className="ln">L{e.line > 0 ? e.line : "?"}</span>
                      <span className="e">{e.message}</span>
                    </div>
                  ))}
                  {result.errors.length > 20 && (
                    <div className="ln" style={{ marginTop: 4 }}>…还有 {result.errors.length - 20} 条</div>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="modal-foot" style={{ display: "flex", justifyContent: "flex-end", padding: "12px 22px", borderTop: "1px solid var(--line)" }}>
            <button className="at-btn at-btn-solid" type="button" onClick={onClose} style={{ padding: "8px 16px", fontSize: 13 }}>完成</button>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ============================================================
   ResetPwModal — POST → 重置密码并一次性展示 API 返回的 initial_password
   ============================================================ */
function ResetPwModal({ user, onClose }: { user: UserRow; onClose: () => void }) {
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
    <Modal title={`重置密码 · ${user.name}`} onClose={onClose}>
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
    </Modal>
  );
}

/* ============================================================
   Tiny flash toast (临时反馈,不弹大 modal)
   ============================================================ */
function FlashToast({ msg }: { msg: string }) {
  return (
    <div
      style={{
        position: "fixed",
        bottom: 24,
        left: "50%",
        transform: "translateX(-50%)",
        background: "var(--ink)",
        color: "oklch(1 0 0)",
        padding: "8px 14px",
        borderRadius: "var(--r-md)",
        fontSize: 12.5,
        zIndex: 200,
        boxShadow: "var(--shadow-pop)",
      }}
    >
      {msg}
    </div>
  );
}
