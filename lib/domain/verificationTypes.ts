/**
 * lib/domain/verificationTypes.ts
 *
 * 验证模式（Verification Mode）专属类型定义。
 *
 * 设计文档: .review-log/20260506_verification_mode_design.md §4
 */

// ---------------------------------------------------------------------------
// Issue-level types
// ---------------------------------------------------------------------------

/** 单条 v1 issue 在当前版本的验证状态 */
export type VerificationIssueStatus = "resolved" | "persists" | "cant_tell";

/** 单条 issue 的验证结果 */
export interface VerificationIssueResult {
  /**
   * 对应 v1 issue 的唯一标识。
   * 格式: "{themeIndex}_{itemIndex}"，如 "1_0"（对应 HolisticReviewReport.themes[1].items[0]）
   */
  issueRef: string;
  /** v1 issue 原始 title（供展示和比对用） */
  issueTitle: string;
  /** 验证状态 */
  status: VerificationIssueStatus;
  /** LLM 给出的判断依据（引用当前版本原文，≤120字） */
  evidence?: string;
  /** 原始 severity（来自 v1，用于评分计算） */
  severity: "high" | "mid" | "low";
}

// ---------------------------------------------------------------------------
// Report-level type
// ---------------------------------------------------------------------------

/** D0 验证模式输出的完整报告 */
export interface VerificationReport {
  /** 对每条 v1 pending issue 的验证结果 */
  issues: VerificationIssueResult[];
  /** 总结：用一句话描述修改进度（如"解决了 8/12 条问题，3 条高危仍未修复"） */
  summary: string;
  /** resolved 的 issue 数 */
  resolvedCount: number;
  /** persists + cant_tell 的 issue 数 */
  remainingCount: number;
  /** LLM 对本次修改质量的总体评价 (-5 到 +5) */
  progressAdjust?: number;
  /** progressAdjust 的理由 */
  progressAdjustReason?: string;
}

// ---------------------------------------------------------------------------
// Pending issue (input to LLM verification call)
// ---------------------------------------------------------------------------

/** 传给 LLM 的待验证 issue 条目（从 v1 HolisticReviewReport 展开后的形式） */
export interface PendingIssue {
  /** "{themeIndex}_{itemIndex}" */
  issueRef: string;
  /** v1 item.title */
  issueTitle: string;
  /** v1 item.severity */
  severity: "high" | "mid" | "low";
}
