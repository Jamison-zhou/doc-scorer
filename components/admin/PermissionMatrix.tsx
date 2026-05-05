"use client";

/**
 * PermissionMatrix — 角色权限矩阵编辑器 (Client Component)
 *
 * 布局:
 *   行 = 权限 (module:* 分一段, action:* 分一段)
 *   列 = 7 个角色
 *   单元格 = 复选框
 *
 * 保护:
 *   - admin 列的 action:permission_manage 复选框 disabled (防自杀)
 *   - "恢复默认" 跳过 admin (admin 始终全权)
 *
 * 状态:
 *   pendingChanges: Map<`${role}:${perm}`, boolean>  (期望值,与初始值不同才记录)
 */

import * as React from "react";
import type { Role } from "@/lib/generated/prisma";

interface MatrixData {
  roles: Role[];
  permissions: readonly string[];
  matrix: Record<string, Record<string, boolean>>;
  defaults: Record<string, Record<string, boolean>>;
}

interface Props {
  data: MatrixData;
  /** 当前登录用户的 role,用于防自杀保护 */
  currentUserRole: Role;
}

// 权限 key 美化标签
const PERM_LABELS: Record<string, string> = {
  "module:overview": "业务总览",
  "module:region": "大区运营",
  "module:standards": "标准系统管理",
  "module:onboarding": "新人导览",
  "module:ops": "系统运维",
  "module:cases": "项目案例库",
  "module:runlogs": "运行日志",
  "module:samples": "样本与回归",
  "module:roster": "员工花名册",
  "module:users": "用户管理",
  "module:llm": "AI 配置",
  "module:snapshots": "配置快照",
  "module:usage": "用量统计",
  "module:maintenance": "数据维护",
  "action:user_create": "新建用户",
  "action:user_delete": "删除用户",
  "action:user_reset_password": "重置密码",
  "action:llm_edit": "编辑 AI 配置",
  "action:llm_test": "测试 AI 配置",
  "action:case_export": "导出案例",
  "action:runlog_export": "导出运行日志",
  "action:maintenance_purge": "数据清理(不可逆)",
  "action:permission_manage": "权限矩阵管理",
};

// 角色中文名 (legacy 4 角色已合并到 pm,矩阵只展示 admin/director/pm/presales 4 列)
const ROLE_LABELS: Record<string, string> = {
  admin: "管理员",
  director: "总监",
  pm: "PM",
  presales: "售前",
};

// 矩阵展示的角色顺序 (legacy 角色不展示但 DB 里仍可能有数据)
const VISIBLE_ROLES = ["admin", "director", "pm", "presales"] as const;

type ChangeKey = string; // `${role}::${perm}`

function changeKey(role: string, perm: string): ChangeKey {
  return `${role}::${perm}`;
}

export function PermissionMatrix({ data, currentUserRole }: Props) {
  const { permissions, matrix, defaults } = data;
  // 矩阵只展示 4 个活跃角色 (legacy region_pm/standards_pm/product_new/product 已合并到 pm)
  const roles = VISIBLE_ROLES.filter((r) =>
    data.roles.includes(r as Role),
  ) as Role[];

  // 本地当前矩阵状态 (从 data.matrix 初始化)
  const [localMatrix, setLocalMatrix] = React.useState<
    Record<string, Record<string, boolean>>
  >(() => JSON.parse(JSON.stringify(matrix)));

  // pendingChanges: key → 当前期望值 (与原始 matrix 不同才存)
  const [pendingChanges, setPendingChanges] = React.useState<
    Map<ChangeKey, boolean>
  >(new Map());

  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [saveOk, setSaveOk] = React.useState(false);

  const modulePerms = permissions.filter((p) => p.startsWith("module:"));
  const actionPerms = permissions.filter((p) => p.startsWith("action:"));

  function isDisabled(role: string, perm: string): boolean {
    // 防自杀: 当前用户的角色的 action:permission_manage 不可修改
    return role === currentUserRole && perm === "action:permission_manage";
  }

  function handleToggle(role: string, perm: string) {
    if (isDisabled(role, perm)) return;
    const key = changeKey(role, perm);
    const newVal = !localMatrix[role]?.[perm];

    setLocalMatrix((prev) => ({
      ...prev,
      [role]: { ...prev[role], [perm]: newVal },
    }));

    setPendingChanges((prev) => {
      const next = new Map(prev);
      // 如果和原始值一致,从 pending 删掉(取消改动)
      if (newVal === matrix[role]?.[perm]) {
        next.delete(key);
      } else {
        next.set(key, newVal);
      }
      return next;
    });
  }

  function handleResetToDefaults() {
    if (!confirm("确认将所有角色(admin 除外)的权限恢复为默认值?")) return;

    const nextMatrix: Record<string, Record<string, boolean>> = JSON.parse(
      JSON.stringify(localMatrix),
    );
    const nextPending = new Map(pendingChanges);

    for (const role of roles) {
      if (role === "admin") continue; // admin 跳过
      for (const perm of permissions) {
        if (isDisabled(role, perm)) continue;
        const defVal = defaults[role]?.[perm] ?? false;
        nextMatrix[role] = { ...nextMatrix[role], [perm]: defVal };
        const key = changeKey(role, perm);
        if (defVal === matrix[role]?.[perm]) {
          nextPending.delete(key);
        } else {
          nextPending.set(key, defVal);
        }
      }
    }

    setLocalMatrix(nextMatrix);
    setPendingChanges(nextPending);
  }

  function handleCancel() {
    setLocalMatrix(JSON.parse(JSON.stringify(matrix)));
    setPendingChanges(new Map());
    setSaveError(null);
    setSaveOk(false);
  }

  async function handleSave() {
    if (pendingChanges.size === 0) return;
    setSaving(true);
    setSaveError(null);
    setSaveOk(false);

    const changes: Array<{ role: Role; permission: string; action: "grant" | "revoke" }> = [];
    for (const [key, val] of pendingChanges) {
      const [role, perm] = key.split("::");
      if (!role || !perm) continue;
      changes.push({
        role: role as Role,
        permission: perm,
        action: val ? "grant" : "revoke",
      });
    }

    try {
      const res = await fetch("/api/admin/permissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes }),
      });
      const j = (await res.json()) as {
        ok?: boolean;
        applied?: number;
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(j.message ?? j.error ?? `HTTP ${res.status}`);
      }
      setSaveOk(true);
      setPendingChanges(new Map());
      // 更新 "原始快照" — 刷新后 pending diff 以新矩阵为基准
      // (无需重新拉 API,本地 localMatrix 已是最新)
      // Note: matrix prop 是 server-fetched 的,这里不 mutate props.
      // 下次用户刷新页面会得到最新数据.
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  const pendingCount = pendingChanges.size;

  return (
    <div>
      {/* 工具栏 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        {pendingCount > 0 && (
          <span
            style={{
              fontSize: 12.5,
              color: "var(--accent-strong)",
              fontWeight: 600,
            }}
          >
            未保存 {pendingCount} 条改动
          </span>
        )}
        <div style={{ flex: 1 }} />
        <button
          type="button"
          className="btn"
          onClick={handleResetToDefaults}
          disabled={saving}
          title="将所有角色(admin 除外)恢复为系统默认权限"
        >
          恢复默认 (admin 不变)
        </button>
        <button
          type="button"
          className="btn"
          onClick={handleCancel}
          disabled={saving || pendingCount === 0}
        >
          取消
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={handleSave}
          disabled={saving || pendingCount === 0}
        >
          {saving
            ? "保存中…"
            : pendingCount > 0
            ? `保存改动 (${pendingCount} 条)`
            : "无改动"}
        </button>
      </div>

      {/* 状态提示 */}
      {saveError && (
        <div
          className="banner warn"
          style={{ marginBottom: 12 }}
        >
          保存失败: {saveError}
        </div>
      )}
      {saveOk && (
        <div
          className="banner"
          style={{ marginBottom: 12, borderColor: "var(--ok, #22c55e)", color: "var(--ok, #16a34a)" }}
        >
          已保存。权限缓存将在 5 分钟内刷新,或用户重新登录后即时生效。
        </div>
      )}

      {/* 矩阵表格 */}
      <div
        className="panel"
        style={{ padding: 0, overflowX: "auto" }}
      >
        <table className="tbl" style={{ minWidth: 900 }}>
          <thead>
            <tr>
              <th
                style={{
                  width: 200,
                  textAlign: "left",
                  padding: "10px 14px",
                  fontSize: 12,
                  color: "var(--ink-3)",
                  fontWeight: 600,
                  position: "sticky",
                  left: 0,
                  background: "var(--panel, #fff)",
                  zIndex: 2,
                }}
              >
                权限
              </th>
              {roles.map((role) => (
                <th
                  key={role}
                  style={{
                    textAlign: "center",
                    padding: "10px 8px",
                    fontSize: 12,
                    color: "var(--ink-3)",
                    fontWeight: 600,
                    minWidth: 80,
                  }}
                >
                  <div>{ROLE_LABELS[role] ?? role}</div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--ink-3)",
                      fontWeight: 400,
                      marginTop: 2,
                    }}
                  >
                    {role}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* 模块入口 section */}
            <SectionHeader label="模块入口" colSpan={roles.length + 1} />
            {modulePerms.map((perm) => (
              <PermRow
                key={perm}
                perm={perm}
                roles={roles}
                localMatrix={localMatrix}
                matrix={matrix}
                pendingChanges={pendingChanges}
                onToggle={handleToggle}
                isDisabled={isDisabled}
              />
            ))}

            {/* 操作权限 section */}
            <SectionHeader label="操作权限" colSpan={roles.length + 1} />
            {actionPerms.map((perm) => (
              <PermRow
                key={perm}
                perm={perm}
                roles={roles}
                localMatrix={localMatrix}
                matrix={matrix}
                pendingChanges={pendingChanges}
                onToggle={handleToggle}
                isDisabled={isDisabled}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div
        className="muted-2"
        style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.6 }}
      >
        灰色复选框为防自杀保护,当前账号角色的权限矩阵管理权限不可取消。
        admin 角色恢复默认时会跳过,不受影响。
      </div>
    </div>
  );
}

// ----------------------------------------------------------------
// 子组件
// ----------------------------------------------------------------

function SectionHeader({
  label,
  colSpan,
}: {
  label: string;
  colSpan: number;
}) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        style={{
          padding: "8px 14px",
          fontSize: 11.5,
          fontWeight: 700,
          color: "var(--ink-3)",
          background: "var(--bg, #f8f9fa)",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
        }}
      >
        {label}
      </td>
    </tr>
  );
}

interface PermRowProps {
  perm: string;
  roles: Role[];
  localMatrix: Record<string, Record<string, boolean>>;
  matrix: Record<string, Record<string, boolean>>;
  pendingChanges: Map<string, boolean>;
  onToggle: (role: string, perm: string) => void;
  isDisabled: (role: string, perm: string) => boolean;
}

function PermRow({
  perm,
  roles,
  localMatrix,
  matrix,
  pendingChanges,
  onToggle,
  isDisabled,
}: PermRowProps) {
  const label = PERM_LABELS[perm] ?? perm;
  const shortKey = perm.replace(/^(module|action):/, "");

  return (
    <tr style={{ borderTop: "1px solid var(--line, #e5e7eb)" }}>
      <td
        style={{
          padding: "8px 14px",
          position: "sticky",
          left: 0,
          background: "var(--panel, #fff)",
          zIndex: 1,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>
          {label}
        </div>
        <div
          style={{ fontSize: 11, color: "var(--ink-3)", fontFamily: "monospace" }}
        >
          {shortKey}
        </div>
      </td>
      {roles.map((role) => {
        const key = `${role}::${perm}`;
        const checked = localMatrix[role]?.[perm] ?? false;
        const isDirty = pendingChanges.has(key);
        const disabled = isDisabled(role, perm);
        const origVal = matrix[role]?.[perm] ?? false;

        return (
          <td
            key={role}
            style={{ textAlign: "center", padding: "8px" }}
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => onToggle(role, perm)}
              title={
                disabled
                  ? "防自杀保护:当前角色的权限管理权限不可取消"
                  : isDirty
                  ? `已修改 (原值: ${origVal ? "已授权" : "未授权"})`
                  : checked
                  ? "已授权"
                  : "未授权"
              }
              style={{
                width: 16,
                height: 16,
                cursor: disabled ? "not-allowed" : "pointer",
                accentColor: isDirty ? "var(--accent-strong, #6366f1)" : undefined,
                opacity: disabled ? 0.4 : 1,
              }}
            />
            {isDirty && (
              <span
                style={{
                  display: "block",
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: "var(--accent-strong, #6366f1)",
                  margin: "2px auto 0",
                }}
              />
            )}
          </td>
        );
      })}
    </tr>
  );
}
