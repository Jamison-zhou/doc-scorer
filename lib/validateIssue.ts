/**
 * Issue 后置校验：让 AI 自由扣分的违规 issue 在代码侧被剔除。
 *
 * 背景：SKILL.md 的"清单是闭集"等约束 AI 偶发违反，导致评分偏严。
 * 通过强制 issue 带 checklist_item 字段 + 代码侧规则校验，把"主观扣分"过滤掉。
 *
 * 校验规则（按 checklist_item）：
 *   #5 模糊词：issue.quote 必须命中 24 词闭集，否则剔除
 *   #7 数据空处理：description/reason 已含关键词则剔除（AI 漏看）
 *   #8 失败处理：同上
 *   #9 并发处理：同上
 *   #11 设备型号：description 已含具体型号则剔除
 *   其他清单项：保留（无法机械校验）
 */

import type { Issue, Requirement } from "./types";

/** 24 词闭集——与 SKILL.md Step 3-B 第 5 项一致 */
const FUZZY_WORDS_24 = [
  "一些", "适当", "尽快", "相关", "若干", "合理",
  "一定数量", "根据情况", "不同情况", "视情况", "等等", "及其他",
  "优化", "完善", "加强", "改善", "适度", "灵活",
  "必要时", "大致", "部分", "通常", "一般", "默认情况下",
];

/** #7 数据空处理：description/reason 中含以下任一关键词即视为已覆盖 */
const EMPTY_DATA_KEYWORDS = [
  "为空", "不存在", "未创建", "未填", "缺失",
  "N/A", "n/a", "未知", "无数据", "为 null", "为 NULL",
  "无记录", "找不到", "空值",
];

/** #8 失败/权限处理：以下关键词视为已覆盖 */
const FAILURE_KEYWORDS = [
  "失败", "重试", "通知管理员", "记录日志", "记错误", "降级",
  "超时", "权限不足", "无权限", "未授权", "401", "403",
  "异常", "回滚", "兜底", "报错", "提示用户",
];

/** #9 并发/重复处理：以下关键词视为已覆盖 */
const CONCURRENCY_KEYWORDS = [
  "并发", "锁", "重复操作", "重复请求", "幂等",
  "去重", "防抖", "节流", "version", "乐观锁", "悲观锁",
  "同时", "竞态",
];

/** #11 设备型号/固件：description 含以下模式视为已覆盖 */
const DEVICE_MODEL_PATTERNS = [
  /[A-Z]{2,}[\-_/][A-Z\d]+/i,   // ESC/POS, K8S-V2, ABC_X1 等
  /[A-Z]+\d+/,                  // Android9, IOS12, K8 等（注意：单纯 [A-Z]+ 不行，要含数字）
  /v\d+\.\d+/i,                  // v1.2 / V2.0
  /\d+\.\d+\.\d+/,               // 1.0.0
  /固件版本/,
  /型号[：:]?\s*\S/,
];

export interface DroppedIssue {
  issue: Issue;
  reason: string;
}

export interface ValidateResult {
  kept: Issue[];
  dropped: DroppedIssue[];
}

/**
 * 校验单条 issue 是否合法。返回 { ok: true } 表示保留；{ ok: false, reason } 表示剔除。
 */
function checkIssue(issue: Issue, req: Requirement | null): { ok: true } | { ok: false; reason: string } {
  // 没有 checklist_item：保留（向后兼容旧 AI 输出，不强制剔除）
  if (!issue.checklist_item) return { ok: true };

  const item = issue.checklist_item.toUpperCase().replace(/^#/, "");

  // #5 模糊词：quote 必须命中 24 词闭集
  if (item === "5") {
    const quote = issue.quote || "";
    const inList = FUZZY_WORDS_24.some((w) => quote.includes(w));
    if (!inList) {
      return {
        ok: false,
        reason: `违反闭集模糊词规则：quote "${quote.slice(0, 30)}..." 不在 24 词清单内`,
      };
    }
    return { ok: true };
  }

  // #7 #8 #9 #11：需要 requirement 上下文
  if (req && (item === "7" || item === "8" || item === "9" || item === "11")) {
    const text = `${req.description ?? ""} ${req.reason ?? ""}`;

    if (item === "7") {
      const hit = EMPTY_DATA_KEYWORDS.some((k) => text.includes(k));
      if (hit) {
        return { ok: false, reason: `#7 数据空处理已在原文覆盖（关键词命中）` };
      }
    }
    if (item === "8") {
      const hit = FAILURE_KEYWORDS.some((k) => text.includes(k));
      if (hit) {
        return { ok: false, reason: `#8 失败处理已在原文覆盖（关键词命中）` };
      }
    }
    if (item === "9") {
      const hit = CONCURRENCY_KEYWORDS.some((k) => text.includes(k));
      if (hit) {
        return { ok: false, reason: `#9 并发处理已在原文覆盖（关键词命中）` };
      }
    }
    if (item === "11") {
      const hit = DEVICE_MODEL_PATTERNS.some((p) => p.test(text));
      if (hit) {
        return { ok: false, reason: `#11 设备型号已在原文标注（模式命中）` };
      }
    }
  }

  return { ok: true };
}

/**
 * 批量校验 issues，剔除违规项。返回保留 + 剔除两个数组。
 */
export function validateIssues(
  issues: Issue[] | undefined,
  requirements: Requirement[],
): ValidateResult {
  if (!Array.isArray(issues)) return { kept: [], dropped: [] };
  const reqMap = new Map<number, Requirement>();
  requirements.forEach((r) => reqMap.set(r.seq, r));

  const kept: Issue[] = [];
  const dropped: DroppedIssue[] = [];

  for (const issue of issues) {
    const req = issue.seq > 0 ? reqMap.get(issue.seq) ?? null : null;
    const result = checkIssue(issue, req);
    if (result.ok) {
      kept.push(issue);
    } else {
      dropped.push({ issue, reason: result.reason });
    }
  }

  return { kept, dropped };
}

/**
 * 按剔除的 issue 数量回补分数。简化策略：
 *   - 高优先级：+5 分
 *   - 中优先级：+3 分
 *   - 低优先级：+1 分
 *   - 总分上限 100
 *
 * 注：dimensions 内部分数无法机械重算（SKILL.md 扣分规则太复杂），
 * 因此仅调整 total_score。verdict 末尾追加校验摘要。
 */
export function rescoreAfterValidation(
  totalScore: number,
  dropped: DroppedIssue[],
): number {
  if (dropped.length === 0) return totalScore;
  const PRIORITY_BONUS: Record<string, number> = {
    高: 5,
    中: 3,
    低: 1,
  };
  let bonus = 0;
  for (const { issue } of dropped) {
    bonus += PRIORITY_BONUS[issue.priority] ?? 2;
  }
  return Math.min(100, totalScore + bonus);
}

/**
 * 根据新 total_score 推导 grade。
 */
export function gradeFromScore(score: number): { grade: string; grade_label: string } {
  if (score >= 90) return { grade: "S", grade_label: "优秀" };
  if (score >= 75) return { grade: "A", grade_label: "良好" };
  if (score >= 60) return { grade: "B", grade_label: "及格" };
  return { grade: "C", grade_label: "不合格" };
}
