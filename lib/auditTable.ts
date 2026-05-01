/**
 * audit_table 处理模块——纯函数，无 I/O。
 *
 * 设计目标（spec §3-§7）：
 * - validateAuditCompleteness：校验 N×13+5 行覆盖率
 * - scoreFromAudit：从 audit 算 total_score / grade / dimensions
 * - synthesizeVerdict：合成 "总分 X 分，{label}。{qualitative}"
 * - deriveIssuesFromAudit：兜底用，从 audit.fail 派生最小 issue
 * - reconcileAuditAndIssues：双向 diff audit ↔ issues
 * - syncAuditAfterIssueDrop：剔除 issue 后把对应 audit 行翻 pass
 * - padMissingAuditRowsAsFail：降级路径，把 AI 漏填行补 fail
 */

// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { AuditEntry, AuditVerdict, Issue } from "./types";

/** 维度归属：每项清单只属于一个维度（spec §3.3） */
export const CHECKLIST_DIMENSION_MAP: Record<string, 1 | 2 | 3 | 4> = {
  // 维度 1：业务场景完整性
  "#1": 1, "#2": 1, "#3": 1, "#4": 1,
  // 维度 2：规则完整性
  "#5": 2, "#6": 2, "#12": 2, "#13": 2, "#G": 2, "#H": 2, "#I": 2,
  // 维度 3：操作步骤可执行性
  "#10": 3, "#11": 3, "#J": 3,
  // 维度 4：边界与异常处理
  "#7": 4, "#8": 4, "#9": 4, "#K": 4,
};

export const DIMENSION_MAX = { 1: 30, 2: 35, 3: 20, 4: 15 } as const;
export const DIMENSION_NAME = {
  1: "业务场景完整性",
  2: "规则完整性",
  3: "操作步骤可执行性",
  4: "边界与异常处理",
} as const;

/** 13 项需求级清单（每条需求重复） */
export const REQ_CHECKLIST: readonly string[] = [
  "#1", "#2", "#3", "#4", "#5", "#6", "#7", "#8", "#9",
  "#10", "#11", "#12", "#13",
];

/** 5 项全局清单（seq=0，整文档共一份） */
export const GLOBAL_CHECKLIST: readonly string[] = ["#G", "#H", "#I", "#J", "#K"];

/** 合法 verdict 枚举 */
export const VERDICT_VALUES: readonly AuditVerdict[] = ["pass", "fail", "n-a"];
