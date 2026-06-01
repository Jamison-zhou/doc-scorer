export const ADMIN_PATH_LABEL: Record<string, string> = {
  "": "管理后台",
  admin: "概览",
  users: "用户管理",
  runlogs: "运行日志",
  dictionaries: "字典维护",
  llm: "AI 配置",
  samples: "样本与回归",
  detectors: "检测项健康度",
  snapshots: "配置快照",
  usage: "用量与账单",
  maintenance: "数据清理与维护",
  quotas: "配额",
  cases: "项目案例库",
  "standard-modules": "标准系统",
  roster: "员工花名册",
  settings: "系统设置",
  "role-reference": "角色权限对照",
};

export const ADMIN_TOP_BAR_PERIODS = ["本周", "本月", "本季"] as const;
export const ADMIN_TOP_BAR_ACTIVE_PERIOD = "本月";
export const ADMIN_TOP_BAR_SEARCH_TITLE = "全局搜索 (⌘K / Ctrl+K)";

export function deriveAdminSectionName(pathname: string): string {
  const segs = pathname.split("/").filter(Boolean);
  if (segs.length <= 1) return "概览";
  const last = segs[segs.length - 1];
  return ADMIN_PATH_LABEL[last] ?? last;
}

export function getAdminAvatarText(name: string, email: string): string {
  const src = name || email || "?";
  return src.slice(0, 2).toUpperCase();
}

export function isAdminTopBarActivePeriod(label: string): boolean {
  return label === ADMIN_TOP_BAR_ACTIVE_PERIOD;
}
