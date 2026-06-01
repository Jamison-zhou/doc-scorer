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
 *   - SWR `/api/admin/users` + initial = SSR 全量数据 (API 不分页,预期 < 200 用户)
 *   - 每次操作后 mutate() 重拉
 *   - SELF_GUARD 服务端二次校验,前端只是 UX
 */

import * as React from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import type { Role, UserRow, UsersResp, UserTableProps } from "./users/userTableTypes";
import {
  countUsers,
  filterUsers,
} from "./users/userTableModel";
import { I } from "./users/UserTableIcons";
import { UserRowView } from "./users/UserTableRow";
import { AddUserModal, CsvImportModal, ResetPwModal } from "./users/UserTableModals";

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
export function UserTable({ initial, currentUserId }: UserTableProps) {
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

  const counts = React.useMemo(() => countUsers(users), [users]);
  const filtered = React.useMemo(
    () => filterUsers(users, { roleFilter, statusFilter, query: q }),
    [users, roleFilter, statusFilter, q],
  );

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
          <span className="mono" style={{ fontSize: 11 }}>全部显示，无分页</span>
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
