import type {
  MaintenanceAction,
  MaintenanceCandidates,
  MaintenanceLogEntry,
  MaintenanceRequestBody,
} from "./maintenanceTypes";

export const MAINTENANCE_ACTIONS: MaintenanceAction[] = [
  {
    key: "gc_files",
    label: "清理过期文档",
    desc: "把 N 天前的上传文档标记为已删除(实际文件保留,可恢复)。",
    needsDays: true,
    candidateField: "files_older_than_30d",
  },
  {
    key: "purge_traces",
    label: "清理 AI 通话记录(彻底删,不可恢复)",
    desc: "彻底删除 N 天前的 AI 模型通话记录,释放数据库空间。一旦删除无法恢复。",
    needsDays: true,
    candidateField: "traces_older_than_30d",
    danger: true,
  },
  {
    key: "purge_login_attempts",
    label: "清理登录尝试记录(彻底删,不可恢复)",
    desc: "彻底删除 N 天前的登录尝试日志(包含成功 / 失败 / 锁定记录)。一旦删除无法恢复。",
    needsDays: true,
    candidateField: "login_attempts_older_than_30d",
    danger: true,
  },
  {
    key: "gc_orphan_solutions",
    label: "清理孤儿方案(彻底删,不可恢复)",
    desc: "彻底删除没关联到任何项目案例的方案记录(异常残留)。一旦删除无法恢复。",
    needsDays: false,
    candidateField: "orphan_solutions",
    danger: true,
  },
];

export function clampMaintenanceDays(input: string | number): number {
  const parsed = typeof input === "number" ? input : Number.parseInt(input, 10);
  if (Number.isNaN(parsed)) return 30;
  return Math.max(1, Math.min(365, parsed));
}

export function getCandidateCount(candidates: MaintenanceCandidates | undefined, action: MaintenanceAction): number {
  return candidates?.[action.candidateField] ?? 0;
}

export function buildOverviewConfirmMessage(action: MaintenanceAction, candidate: number, days: number): string {
  const threshold = action.needsDays ? `(按 ${days} 天阈值)` : "";
  return `${action.label}\n\n${action.desc}\n\n待处理:${candidate} 条${threshold}\n\n确认执行?`;
}

export function buildSecondConfirmMessage(candidate: number): string {
  return `⚠️ 二次确认\n\n本操作不可恢复,将影响 ${candidate} 条记录。\n\n请输入 DELETE 确认执行:`;
}

export function buildNoCandidateLogMessage(action: MaintenanceAction): string {
  return `${action.label}:没有需要处理的`;
}

export function buildCancelLogMessage(action: MaintenanceAction): string {
  return `${action.label}:已取消(二次确认未通过)`;
}

export function buildSuccessLogMessage(action: MaintenanceAction, affected: number): string {
  return `${action.label}:已处理 ${affected} 条`;
}

export function buildFailureLogMessage(action: MaintenanceAction, error: unknown): string {
  return `${action.label} 失败:${error instanceof Error ? error.message : "未知错误"}`;
}

export function buildMaintenanceRequestBody(action: MaintenanceAction, days: number): MaintenanceRequestBody {
  return {
    action: action.key,
    days,
    confirm: true,
  };
}

export function prependMaintenanceLog(
  logs: MaintenanceLogEntry[],
  msg: string,
  ok: boolean,
  t: string,
): MaintenanceLogEntry[] {
  return [{ t, msg, ok }, ...logs].slice(0, 20);
}
