/**
 * /admin/role-reference — 角色权限对照 (只读)
 *
 * 权限: module:users (admin / director / pm 均可访问)
 * 只读展示 DEFAULT_PERMISSIONS 4 个活跃角色的权限对照表.
 * 不可编辑 — 权限现在硬编码在 lib/platform/permissions.ts.
 */

import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/platform/permissions";
import { DEFAULT_PERMISSIONS, MODULE_PERMISSIONS, ACTION_PERMISSIONS } from "@/lib/platform/permissions";

export const dynamic = "force-dynamic";

// 展示的 4 个活跃角色
const ACTIVE_ROLES = ["admin", "director", "pm", "presales"] as const;
type ActiveRole = (typeof ACTIVE_ROLES)[number];

const ROLE_LABELS: Record<ActiveRole, string> = {
  admin: "管理员",
  director: "总监",
  pm: "PM",
  presales: "售前",
};

const PERM_LABELS: Record<string, string> = {
  "module:overview": "业务总览",
  "module:standards": "标准系统管理",
  "module:cases": "项目案例库",
  "module:runlogs": "运行日志",
  "module:samples": "样本与回归",
  "module:roster": "员工花名册",
  "module:users": "用户管理",
  "module:llm": "AI 配置",
  "module:snapshots": "配置快照",
  "module:usage": "用量统计",
  "module:maintenance": "数据维护",
  "module:settings": "系统设置",
  "module:conversions": "需求转换",
  "action:user_create": "新建用户",
  "action:user_delete": "删除用户",
  "action:user_reset_password": "重置密码",
  "action:llm_edit": "编辑 AI 配置",
  "action:llm_test": "测试 AI 配置",
  "action:case_export": "导出案例",
  "action:runlog_export": "导出运行日志",
  "action:maintenance_purge": "数据清理(不可逆)",
};

export default async function RoleReferencePage() {
  const a = await requirePermission("module:users");
  if (!a.ok) redirect("/admin");

  const modulePerms = Object.values(MODULE_PERMISSIONS);
  const actionPerms = Object.values(ACTION_PERMISSIONS);

  // Build a set per active role for fast lookup
  const permSets = Object.fromEntries(
    ACTIVE_ROLES.map((r) => [r, new Set<string>(DEFAULT_PERMISSIONS[r] ?? [])]),
  ) as Record<ActiveRole, Set<string>>;

  function hasIt(role: ActiveRole, perm: string): boolean {
    // admin always has everything
    if (role === "admin") return true;
    return permSets[role].has(perm);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 角色权限</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>角色权限对照</h1>
          <p className="page-sub" style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>只读 · 本系统采用硬编码角色权限</p>
        </div>
      </div>

      <div
        className="at-card"
        style={{
          marginBottom: 16,
          padding: "12px 18px",
          fontSize: 13,
          color: "var(--ink-2)",
          lineHeight: 1.7,
        }}
      >
        本系统采用硬编码角色权限，不支持在 UI 上动态修改。
        如需调整，修改{" "}
        <code
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 11.5,
            background: "var(--paper-3)",
            padding: "1px 7px",
            borderRadius: "var(--r-sm)",
            color: "var(--terra)",
          }}
        >
          lib/platform/permissions.ts
        </code>{" "}
        的{" "}
        <code
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 11.5,
            background: "var(--paper-3)",
            padding: "1px 7px",
            borderRadius: "var(--r-sm)",
            color: "var(--terra)",
          }}
        >
          DEFAULT_PERMISSIONS
        </code>{" "}
        常量并提交 PR。
      </div>

      <div className="at-card table-wrap" style={{ padding: 0, overflowX: "auto" }}>
        <table className="at-tbl tbl" style={{ minWidth: 640 }}>
          <thead>
            <tr>
              <th
                style={{
                  width: 220,
                  textAlign: "left",
                  padding: "10px 14px",
                  position: "sticky",
                  left: 0,
                  background: "oklch(1 0 0 / 0.45)",
                  zIndex: 2,
                }}
              >
                权限
              </th>
              {ACTIVE_ROLES.map((role) => (
                <th
                  key={role}
                  style={{
                    textAlign: "center",
                    padding: "10px 8px",
                    minWidth: 90,
                  }}
                >
                  <div style={{ color: "var(--ink)", fontFamily: "var(--font-display)", fontSize: 14, fontWeight: 400, letterSpacing: 0 }}>
                    {ROLE_LABELS[role]}
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--ink-4)",
                      fontWeight: 400,
                      marginTop: 2,
                      fontFamily: "var(--font-mono)",
                      letterSpacing: "0.1em",
                    }}
                  >
                    {role}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* 模块入口 */}
            <SectionRow label="模块入口" colSpan={ACTIVE_ROLES.length + 1} />
            {modulePerms.map((perm) => (
              <PermRow
                key={perm}
                perm={perm}
                label={PERM_LABELS[perm] ?? perm}
                roles={ACTIVE_ROLES}
                hasIt={hasIt}
              />
            ))}

            {/* 操作权限 */}
            <SectionRow label="操作权限" colSpan={ACTIVE_ROLES.length + 1} />
            {actionPerms.map((perm) => (
              <PermRow
                key={perm}
                perm={perm}
                label={PERM_LABELS[perm] ?? perm}
                roles={ACTIVE_ROLES}
                hasIt={hasIt}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div
        style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.6, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}
      >
        ✓ = 有权限 · — = 无权限 · admin 角色始终拥有所有权限
      </div>
    </div>
  );
}

function SectionRow({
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
          fontFamily: "var(--font-mono)",
          fontSize: 10.5,
          fontWeight: 700,
          color: "var(--terra)",
          background: "var(--paper-2)",
          textTransform: "uppercase",
          letterSpacing: "0.2em",
        }}
      >
        {label}
      </td>
    </tr>
  );
}

function PermRow({
  perm,
  label,
  roles,
  hasIt,
}: {
  perm: string;
  label: string;
  roles: readonly ActiveRole[];
  hasIt: (role: ActiveRole, perm: string) => boolean;
}) {
  const shortKey = perm.replace(/^(module|action):/, "");
  return (
    <tr style={{ borderTop: "1px solid var(--line)" }}>
      <td
        style={{
          padding: "9px 14px",
          position: "sticky",
          left: 0,
          background: "oklch(1 0 0 / 0.7)",
          zIndex: 1,
        }}
      >
        <div style={{ fontSize: 13, color: "var(--ink)" }}>
          {label}
        </div>
        <div
          style={{
            fontSize: 10.5,
            color: "var(--ink-3)",
            fontFamily: "var(--font-mono)",
            marginTop: 2,
          }}
        >
          {shortKey}
        </div>
      </td>
      {roles.map((role) => {
        const granted = hasIt(role, perm);
        return (
          <td
            key={role}
            style={{ textAlign: "center", padding: "9px 8px" }}
          >
            {granted ? (
              <span
                className="at-tag at-tag-ok"
                style={{ fontSize: 10, padding: "2px 8px" }}
                title="有权限"
              >
                ✓
              </span>
            ) : (
              <span
                style={{ fontSize: 13, color: "var(--ink-4)" }}
                title="无权限"
              >
                —
              </span>
            )}
          </td>
        );
      })}
    </tr>
  );
}
