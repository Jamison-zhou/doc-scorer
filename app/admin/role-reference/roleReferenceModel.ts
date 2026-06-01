export const ROLE_REFERENCE_ACTIVE_ROLES = ["admin", "director", "pm", "presales"] as const;

export type RoleReferenceActiveRole = (typeof ROLE_REFERENCE_ACTIVE_ROLES)[number];

const ROLE_REFERENCE_ROLE_LABELS: Record<RoleReferenceActiveRole, string> = {
  admin: "管理员",
  director: "总监",
  pm: "PM",
  presales: "售前",
};

const ROLE_REFERENCE_PERMISSION_LABELS: Record<string, string> = {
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

export function getRoleReferenceRoleLabel(role: RoleReferenceActiveRole): string {
  return ROLE_REFERENCE_ROLE_LABELS[role];
}

export function getRoleReferencePermissionLabel(permission: string): string {
  return ROLE_REFERENCE_PERMISSION_LABELS[permission] ?? permission;
}

export function getRoleReferenceShortKey(permission: string): string {
  return permission.replace(/^(module|action):/, "");
}

export function buildRoleReferencePermissionSets(
  permissions: Partial<Record<RoleReferenceActiveRole, readonly string[]>>,
): Record<RoleReferenceActiveRole, Set<string>> {
  return Object.fromEntries(
    ROLE_REFERENCE_ACTIVE_ROLES.map((role) => [role, new Set<string>(permissions[role] ?? [])]),
  ) as Record<RoleReferenceActiveRole, Set<string>>;
}

export function hasRoleReferencePermission(
  role: RoleReferenceActiveRole,
  permission: string,
  permissionSets: Record<RoleReferenceActiveRole, Set<string>>,
): boolean {
  if (role === "admin") return true;
  return permissionSets[role].has(permission);
}
