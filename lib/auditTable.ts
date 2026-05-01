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

import type { AuditEntry, AuditVerdict, Issue } from "./types";
// Issue is imported for future functions (scoreFromAudit, etc.); suppress unused warning until then
// eslint-disable-next-line @typescript-eslint/no-unused-vars
type _Issue = Issue;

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

export interface AuditCompleteness {
  ok: boolean;
  missing: string[];   // 缺失的 (seq, checklist) 组合，格式 "(seq=N,#X)"
  extra: string[];     // 多余/越界的行
  invalid: string[];   // 字段非法（verdict 非枚举值等）
}

/**
 * 校验 audit_table 是否覆盖 N×13+5 行——完整性是 schema 硬约束。
 *
 * 检查项：
 * 1. 行数等于 N×13+5（隐含在 missing/extra 计算中）
 * 2. 每个 seq ∈ [1..N]，13 项 #1-#13 各出现 1 次
 * 3. 全局 5 项 #G-#K 各以 seq=0 出现 1 次
 * 4. checklist 是合法枚举（#1-#13 / #G-#K）
 * 5. verdict 是合法枚举（pass / fail / n-a）
 */
export function validateAuditCompleteness(
  audit: AuditEntry[],
  requirementCount: number,
): AuditCompleteness {
  const missing: string[] = [];
  const extra: string[] = [];
  const invalid: string[] = [];

  // 期望集合
  const expected = new Set<string>();
  for (let seq = 1; seq <= requirementCount; seq++) {
    for (const c of REQ_CHECKLIST) expected.add(`(seq=${seq},${c})`);
  }
  for (const c of GLOBAL_CHECKLIST) expected.add(`(seq=0,${c})`);

  // 实际见到的 (seq, checklist) 集合（同时检测重复）
  const seen = new Map<string, number>();
  for (const row of audit) {
    const key = `(seq=${row.seq},${row.checklist})`;
    seen.set(key, (seen.get(key) ?? 0) + 1);

    // 检查 verdict 合法性
    if (!VERDICT_VALUES.includes(row.verdict as AuditVerdict)) {
      invalid.push(`${key} verdict=${JSON.stringify(row.verdict)}`);
    }
  }

  // 算 missing：expected - seen
  for (const k of expected) {
    if (!seen.has(k)) missing.push(k);
  }
  // 算 extra：seen - expected（含越界 seq、越界 checklist、重复行）
  for (const [k, count] of seen.entries()) {
    if (!expected.has(k)) extra.push(k);
    else if (count > 1) extra.push(`${k} (重复 ${count} 次)`);
  }

  const ok = missing.length === 0 && extra.length === 0 && invalid.length === 0;
  return { ok, missing, extra, invalid };
}
