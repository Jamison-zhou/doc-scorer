/**
 * @deprecated 2026-05-01 detector 重设计已废弃此模块。
 * 字典常量（EMPTY_DATA_KEYWORDS / FAILURE_KEYWORDS / CONCURRENCY_KEYWORDS / DEVICE_MODEL_PATTERNS）
 * 在 P1/P2 detector 实现中以默认 seed 形式重新出现，最终单源真实数据移到 DB Dictionary 表。
 * validateIssues 函数本身（"减分剔除"逻辑）整体废弃，新架构由代码 detector 主动产出 issue。
 * 当前文件保留是因为 score/rescore 路由还引用，P2 一并清理。
 *
 * Spec: docs/superpowers/specs/2026-05-01-detector-redesign-design.md §6.1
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

