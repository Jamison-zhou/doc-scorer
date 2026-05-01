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
  expected.forEach((k) => {
    if (!seen.has(k)) missing.push(k);
  });
  // 算 extra：seen - expected（含越界 seq、越界 checklist、重复行）
  seen.forEach((count, k) => {
    if (!expected.has(k)) extra.push(k);
    else if (count > 1) extra.push(`${k} (重复 ${count} 次)`);
  });

  const ok = missing.length === 0 && extra.length === 0 && invalid.length === 0;
  return { ok, missing, extra, invalid };
}

export interface DimensionScore {
  name: string;
  score: number;
  max: number;
  pass: number;
  fail: number;
  na: number;
  comment: string;
}

export interface ScoringResult {
  total_score: number;
  grade: "S" | "A" | "B" | "C";
  grade_label: "优秀" | "良好" | "及格" | "不合格";
  dimensions: DimensionScore[];
}

/**
 * 从 audit_table 算分（spec §4.1）。
 * 公式：score(d) = round(max(d) × pass / (pass + fail))，n-a 排除分母；全 n-a → max。
 * N=0 特殊规则：所有维度强制 0 分（spec §4.5）。
 */
export function scoreFromAudit(
  audit: AuditEntry[],
  requirementCount: number,
): ScoringResult {
  // 按维度分桶
  const buckets = new Map<1 | 2 | 3 | 4, { pass: number; fail: number; na: number }>();
  for (const d of [1, 2, 3, 4] as const) {
    buckets.set(d, { pass: 0, fail: 0, na: 0 });
  }
  for (const row of audit) {
    const dim = CHECKLIST_DIMENSION_MAP[row.checklist];
    if (!dim) continue;
    const b = buckets.get(dim)!;
    if (row.verdict === "pass") b.pass++;
    else if (row.verdict === "fail") b.fail++;
    else if (row.verdict === "n-a") b.na++;
  }

  const dimensions: DimensionScore[] = [];
  let total = 0;
  for (const d of [1, 2, 3, 4] as const) {
    const b = buckets.get(d)!;
    const max = DIMENSION_MAX[d];
    const applicable = b.pass + b.fail;
    let score: number;
    if (requirementCount === 0) {
      score = 0;  // spec §4.5：N=0 时所有维度 0 分
    } else if (applicable === 0) {
      score = max;  // 全 n-a → 满分
    } else {
      score = Math.round((max * b.pass) / applicable);
    }
    total += score;
    dimensions.push({
      name: DIMENSION_NAME[d],
      score,
      max,
      pass: b.pass,
      fail: b.fail,
      na: b.na,
      comment: `${b.pass + b.fail + b.na} 项 ${b.pass} pass / ${b.fail} fail / ${b.na} n-a`,
    });
  }

  let grade: "S" | "A" | "B" | "C";
  let grade_label: "优秀" | "良好" | "及格" | "不合格";
  if (total >= 90) { grade = "S"; grade_label = "优秀"; }
  else if (total >= 75) { grade = "A"; grade_label = "良好"; }
  else if (total >= 60) { grade = "B"; grade_label = "及格"; }
  else { grade = "C"; grade_label = "不合格"; }

  return { total_score: total, grade, grade_label, dimensions };
}

/** 软校验：qualitative 中含数字+"分" 或评级关键词时，认定为违规，仅返回数字部分 */
const QUALITATIVE_BANNED_RE = /(总分\s*\d+\s*分|[SABC]\s*等级|评级\s*[SABC]|优秀|良好|及格|不合格)/;

/**
 * 合成最终 verdict（spec §3.5 / D16）。
 * 数字部分由代码生成，定性部分允许 AI flair（但不能含数字 / 等级，含则丢弃）。
 */
export function synthesizeVerdict(
  scoring: Pick<ScoringResult, "total_score" | "grade_label">,
  verdictQualitative: string,
): string {
  const numericPart = `总分 ${scoring.total_score} 分，${scoring.grade_label}。`;
  const trimmed = (verdictQualitative ?? "").trim();
  if (!trimmed) return numericPart;
  if (QUALITATIVE_BANNED_RE.test(trimmed)) return numericPart;
  return numericPart + trimmed;
}

/**
 * 从 audit.fail 行派生最小 issue（兜底用，预期不走到）。
 * 仅返回 seq / checklist_item / problem=evidence；quote / rewrite 留空，由前端识别为"无引用"。
 */
export function deriveIssuesFromAudit(
  audit: AuditEntry[],
): Pick<Issue, "seq" | "checklist_item" | "problem">[] {
  return audit
    .filter(r => r.verdict === "fail")
    .map(r => ({ seq: r.seq, checklist_item: r.checklist, problem: r.evidence }));
}

export interface ReconcileResult {
  ok: boolean;
  warnings: string[];
  missingIssues: AuditEntry[];   // audit.fail 没对应 issue
  orphanIssues: Issue[];          // issues 没对应 audit.fail
}

/**
 * 双向 diff audit ↔ issues。
 * 匹配规则：
 *   - 优先 (seq, checklist_item) 精确匹配
 *   - issue.checklist_item 缺失时，按 (seq, problem 文本是否包含 audit.evidence) 模糊匹配
 */
export function reconcileAuditAndIssues(
  audit: AuditEntry[],
  issues: Issue[],
): ReconcileResult {
  const failRows = audit.filter(r => r.verdict === "fail");
  const matchedAuditKeys = new Set<string>();
  const orphanIssues: Issue[] = [];

  for (const issue of issues) {
    let matchedKey: string | null = null;
    if (issue.checklist_item) {
      const key = `(seq=${issue.seq},${issue.checklist_item})`;
      const found = failRows.find(r => `(seq=${r.seq},${r.checklist})` === key);
      if (found) matchedKey = key;
    } else {
      const found = failRows.find(
        r => r.seq === issue.seq &&
             r.evidence.length > 0 &&
             issue.problem.includes(r.evidence)
      );
      if (found) matchedKey = `(seq=${found.seq},${found.checklist})`;
    }
    if (matchedKey) matchedAuditKeys.add(matchedKey);
    else orphanIssues.push(issue);
  }

  const missingIssues: AuditEntry[] = failRows.filter(
    r => !matchedAuditKeys.has(`(seq=${r.seq},${r.checklist})`)
  );

  const warnings: string[] = [];
  if (missingIssues.length > 0) {
    warnings.push(`audit 有 ${missingIssues.length} 条 fail 但 issues 没对应`);
  }
  if (orphanIssues.length > 0) {
    warnings.push(`issues 有 ${orphanIssues.length} 条没对应 audit.fail（孤儿）`);
  }

  return {
    ok: missingIssues.length === 0 && orphanIssues.length === 0,
    warnings,
    missingIssues,
    orphanIssues,
  };
}

/**
 * validateIssue 剔除某条 issue（认定 AI 误报扣分）后，把对应 audit 行翻回 pass。
 * - 优先 (seq, checklist_item) 精确匹配
 * - 缺 checklist_item 时按 (seq, problem ⊇ evidence) 模糊匹配
 * - 都失败：保留原 fail，写 console.warn
 * 返回新数组（immutable）。
 */
export function syncAuditAfterIssueDrop(
  audit: AuditEntry[],
  droppedIssues: Issue[],
): AuditEntry[] {
  const toFlip = new Set<number>();
  for (const issue of droppedIssues) {
    let idx = -1;
    if (issue.checklist_item) {
      idx = audit.findIndex(
        r => r.seq === issue.seq && r.checklist === issue.checklist_item && r.verdict === "fail"
      );
    }
    if (idx < 0) {
      idx = audit.findIndex(
        r => r.seq === issue.seq &&
             r.verdict === "fail" &&
             r.evidence.length > 0 &&
             issue.problem.includes(r.evidence)
      );
    }
    if (idx >= 0) toFlip.add(idx);
    else {
      console.warn(
        `[syncAuditAfterIssueDrop] 无法匹配 dropped issue (seq=${issue.seq}, item=${issue.checklist_item ?? "?"})`
      );
    }
  }
  return audit.map((r, i) => toFlip.has(i) ? { ...r, verdict: "pass" as const } : r);
}

/**
 * 降级路径：把 AI 漏填的 audit 行补成 verdict=fail 占位。
 * spec D14：让 scoreFromAudit 算出真实 [0, 100] 分数（虽然偏低），前端零改动。
 *
 * @param missing - validateAuditCompleteness 返回的 missing 列表，格式 ["(seq=N,#X)", ...]
 */
export function padMissingAuditRowsAsFail(
  audit: AuditEntry[],
  _requirementCount: number,
  missing: string[],
): AuditEntry[] {
  if (missing.length === 0) return audit;
  const additions: AuditEntry[] = missing.map(key => {
    const m = key.match(/\(seq=(\d+),(.+)\)$/);
    if (!m) {
      return { seq: 0, checklist: key, verdict: "fail" as const, evidence: "AI 未输出该项，按 fail 计入" };
    }
    return {
      seq: Number(m[1]),
      checklist: m[2],
      verdict: "fail" as const,
      evidence: "AI 未输出该项，按 fail 计入",
    };
  });
  return [...audit, ...additions];
}
