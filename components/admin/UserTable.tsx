"use client";

/**
 * UserTable —— /admin/users 列表 + 操作 (P4 Task 15)
 *
 * 操作矩阵
 * --------
 * - 改角色:select (presales|product|admin) 即时 PATCH
 * - 改配额:input number,onBlur 触发 PATCH
 * - 启用/停用:toggle button → PATCH is_active
 * - 重置密码:button → POST → modal 显示临时密码 (一次性,带"复制")
 * - 删除:button → confirm → DELETE (软删 is_active=false,等价于停用)
 * - 添加用户:顶部按钮 → modal 表单 → POST
 * - 批量导入:顶部按钮 → modal 上传 .csv → POST → result modal
 *
 * SELF_GUARD UI 层:对 currentUserId 行禁用 (改角色 / 停用 / 删除 / 重置密码),
 * 显示 "(自己)" 灰色标记。
 *
 * 数据流
 * ------
 * SWR `/api/admin/users` + initial 来自 SSR;每次成功操作后 mutate() 重拉。
 */

import * as React from "react";
import useSWR from "swr";
import { swrFetcher, FetchError } from "@/lib/platform/swrFetcher";
import { Modal, useToast } from "@/components/ui";

type Role = "presales" | "product" | "admin";

interface UserRow {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  role: Role;
  is_active: boolean;
  daily_quota: number;
  last_login_at: Date | string | null;
  created_at: Date | string;
}

interface UsersResp {
  users: UserRow[];
}

interface Props {
  initial: UserRow[];
  currentUserId: string;
}

const ROLES: Role[] = ["presales", "product", "admin"];
const ROLE_LABEL: Record<Role, string> = {
  presales: "售前",
  product: "产品",
  admin: "管理员",
};

export function UserTable({ initial, currentUserId }: Props) {
  const { data, mutate, isValidating } = useSWR<UsersResp>("/api/admin/users", swrFetcher, {
    fallbackData: { users: initial },
    revalidateOnFocus: false,
  });
  const users = data?.users ?? initial;
  const toast = useToast();

  // ---- 弹窗状态 ----
  const [newOpen, setNewOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [tempPwd, setTempPwd] = React.useState<{ email: string; password: string } | null>(null);

  // ---- API 包装 ----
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
      toast.show("已更新", "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "更新失败", "error");
    }
  }

  async function deleteUser(u: UserRow): Promise<void> {
    if (!confirm(`确定停用 ${u.name} (${u.email}) ?\n用户将无法登录,数据不会被删除。`)) return;
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      await mutate();
      toast.show("已停用", "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "操作失败", "error");
    }
  }

  async function resetPassword(u: UserRow): Promise<void> {
    if (!confirm(`生成 ${u.name} 的临时密码?\n生成后请尽快当面 / 钉钉告知用户。`)) return;
    try {
      const res = await fetch(`/api/admin/users/${u.id}/reset-password`, { method: "POST" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      const j = (await res.json()) as { temp_password: string };
      setTempPwd({ email: u.email ?? u.phone ?? u.name, password: j.temp_password });
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "重置失败", "error");
    }
  }

  return (
    <div>
      <div className="mb-3 flex gap-2">
        <button
          type="button"
          onClick={() => setNewOpen(true)}
          className="text-sm bg-slate-900 text-white px-3 py-1.5 rounded hover:bg-slate-700"
        >
          + 添加用户
        </button>
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="text-sm bg-white border border-slate-300 px-3 py-1.5 rounded hover:bg-slate-50"
        >
          批量导入 CSV
        </button>
        <span className="flex-1" />
        {isValidating && <span className="text-xs text-slate-400 self-center">同步中…</span>}
      </div>

      <div className="overflow-x-auto bg-white border border-slate-200 rounded">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="text-left px-3 py-2 font-medium">姓名</th>
              <th className="text-left px-3 py-2 font-medium">账号</th>
              <th className="text-left px-3 py-2 font-medium">角色</th>
              <th className="text-right px-3 py-2 font-medium">日配额</th>
              <th className="text-left px-3 py-2 font-medium">状态</th>
              <th className="text-left px-3 py-2 font-medium">最近登录</th>
              <th className="text-right px-3 py-2 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <UserRowView
                key={u.id}
                user={u}
                isSelf={u.id === currentUserId}
                onPatch={(patch) => patchUser(u.id, patch)}
                onResetPassword={() => resetPassword(u)}
                onDelete={() => deleteUser(u)}
              />
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-slate-400 py-8">
                  暂无用户。点击「添加用户」开始。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <NewUserModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreated={() => mutate()}
        onShowTempPassword={(email, pw) => setTempPwd({ email, password: pw })}
      />
      <ImportCsvModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onDone={() => mutate()}
      />
      <TempPasswordModal pwd={tempPwd} onClose={() => setTempPwd(null)} />
    </div>
  );
}

/* =========================================================== */
/*  Row                                                        */
/* =========================================================== */

interface RowProps {
  user: UserRow;
  isSelf: boolean;
  onPatch: (patch: Partial<UserRow>) => void;
  onResetPassword: () => void;
  onDelete: () => void;
}

function UserRowView({ user, isSelf, onPatch, onResetPassword, onDelete }: RowProps) {
  const [quotaLocal, setQuotaLocal] = React.useState(user.daily_quota);
  React.useEffect(() => setQuotaLocal(user.daily_quota), [user.daily_quota]);

  return (
    <tr className={`border-t border-slate-100 ${!user.is_active ? "bg-slate-50/50" : ""}`}>
      <td className="px-3 py-2">
        {user.name}
        {isSelf && <span className="ml-1 text-xs text-slate-400">(自己)</span>}
      </td>
      <td className="px-3 py-2 text-slate-600">{user.email ?? user.phone ?? "—"}</td>
      <td className="px-3 py-2">
        <select
          value={user.role}
          disabled={isSelf}
          onChange={(e) => onPatch({ role: e.target.value as Role })}
          className="text-sm border border-slate-200 rounded px-1.5 py-0.5 disabled:bg-slate-100 disabled:text-slate-400"
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-2 text-right">
        <input
          type="number"
          min={0}
          value={quotaLocal}
          onChange={(e) => setQuotaLocal(Number(e.target.value))}
          onBlur={() => {
            if (quotaLocal !== user.daily_quota && Number.isFinite(quotaLocal)) {
              onPatch({ daily_quota: quotaLocal });
            }
          }}
          className="w-20 text-sm text-right border border-slate-200 rounded px-1.5 py-0.5 tabular-nums"
        />
      </td>
      <td className="px-3 py-2">
        <button
          type="button"
          disabled={isSelf}
          onClick={() => onPatch({ is_active: !user.is_active })}
          className={`text-xs px-2 py-0.5 rounded ${
            user.is_active
              ? "bg-emerald-50 text-emerald-700"
              : "bg-slate-100 text-slate-500"
          } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          {user.is_active ? "启用" : "已停用"}
        </button>
      </td>
      <td className="px-3 py-2 text-slate-600 text-xs">
        {user.last_login_at ? new Date(user.last_login_at).toLocaleString("zh-CN") : "—"}
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        <button
          type="button"
          onClick={onResetPassword}
          disabled={isSelf}
          className="text-xs text-slate-600 hover:text-slate-900 disabled:opacity-40 mr-3"
        >
          重置密码
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={isSelf || !user.is_active}
          className="text-xs text-red-600 hover:text-red-800 disabled:opacity-40"
        >
          停用
        </button>
      </td>
    </tr>
  );
}

/* =========================================================== */
/*  添加用户 Modal                                              */
/* =========================================================== */

interface NewModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  onShowTempPassword: (email: string, pw: string) => void;
}

function NewUserModal({ open, onClose, onCreated, onShowTempPassword }: NewModalProps) {
  const toast = useToast();
  const [email, setEmail] = React.useState("");
  const [name, setName] = React.useState("");
  const [role, setRole] = React.useState<Role>("presales");
  const [quota, setQuota] = React.useState(100);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setEmail("");
      setName("");
      setRole("presales");
      setQuota(100);
      setSubmitting(false);
    }
  }, [open]);

  async function submit(): Promise<void> {
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, role, daily_quota: quota }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { message?: string };
        throw new FetchError(res.status, j.message ?? `HTTP ${res.status}`, j);
      }
      const j = (await res.json()) as { initial_password?: string };
      onCreated();
      onClose();
      if (j.initial_password) {
        onShowTempPassword(email, j.initial_password);
      } else {
        toast.show("用户已创建", "success");
      }
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "创建失败", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="添加用户"
      description="email + 姓名 + 角色,系统会生成 8 位临时密码,创建后弹出供你告知用户。"
    >
      <div className="space-y-3">
        <Field label="Email">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border border-slate-200 rounded px-2 py-1 text-sm"
            placeholder="user@example.com"
          />
        </Field>
        <Field label="姓名">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border border-slate-200 rounded px-2 py-1 text-sm"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="角色">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="w-full border border-slate-200 rounded px-2 py-1 text-sm"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="日配额">
            <input
              type="number"
              min={0}
              value={quota}
              onChange={(e) => setQuota(Number(e.target.value))}
              className="w-full border border-slate-200 rounded px-2 py-1 text-sm tabular-nums"
            />
          </Field>
        </div>
        <div className="pt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="text-sm px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={submitting || !email || !name}
            onClick={submit}
            className="text-sm bg-slate-900 text-white px-3 py-1.5 rounded hover:bg-slate-700 disabled:opacity-50"
          >
            {submitting ? "提交中…" : "创建"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* =========================================================== */
/*  批量导入 Modal                                              */
/* =========================================================== */

interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: { line: number; message: string }[];
}

function ImportCsvModal({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [file, setFile] = React.useState<File | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<ImportResult | null>(null);

  React.useEffect(() => {
    if (!open) {
      setFile(null);
      setSubmitting(false);
      setResult(null);
    }
  }, [open]);

  async function submit(): Promise<void> {
    if (!file) return;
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
      toast.show(e instanceof Error ? e.message : "导入失败", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="批量导入用户"
      description="CSV header: email, name, role[, daily_quota]。role 为 presales / product / admin。"
    >
      {!result ? (
        <div className="space-y-3">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm"
          />
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-sm px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!file || submitting}
              onClick={submit}
              className="text-sm bg-slate-900 text-white px-3 py-1.5 rounded hover:bg-slate-700 disabled:opacity-50"
            >
              {submitting ? "导入中…" : "开始导入"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <ul className="space-y-1">
            <li>
              新建:<b>{result.created}</b>
            </li>
            <li>
              更新:<b>{result.updated}</b>
            </li>
            <li>
              跳过:<b>{result.skipped}</b>
            </li>
          </ul>
          {result.errors.length > 0 && (
            <div>
              <div className="font-medium text-red-700 mb-1">
                {result.errors.length} 行错误:
              </div>
              <ul className="text-xs text-red-700 space-y-0.5 max-h-40 overflow-y-auto bg-red-50 p-2 rounded">
                {result.errors.map((e, i) => (
                  <li key={i}>
                    {e.line > 0 ? `行 ${e.line}` : "—"}: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="text-sm bg-slate-900 text-white px-3 py-1.5 rounded hover:bg-slate-700"
            >
              完成
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* =========================================================== */
/*  临时密码展示 Modal                                           */
/* =========================================================== */

function TempPasswordModal({
  pwd,
  onClose,
}: {
  pwd: { email: string; password: string } | null;
  onClose: () => void;
}) {
  const toast = useToast();
  if (!pwd) return null;
  return (
    <Modal
      open={!!pwd}
      onClose={onClose}
      title="临时密码 (一次性显示)"
      description={`请尽快当面 / 钉钉告知 ${pwd.email}。关闭弹窗后无法再次查看。`}
    >
      <div className="space-y-3">
        <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2 font-mono text-base tabular-nums select-all">
          {pwd.password}
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(pwd.password).then(
                () => toast.show("已复制", "success"),
                () => toast.show("复制失败,请手动选择", "error"),
              );
            }}
            className="text-sm px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50"
          >
            复制
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-sm bg-slate-900 text-white px-3 py-1.5 rounded hover:bg-slate-700"
          >
            我已记下,关闭
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* =========================================================== */
/*  小工具                                                       */
/* =========================================================== */

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-slate-500 mb-1 block">{label}</span>
      {children}
    </label>
  );
}
