// 共享类型定义。前后端、组件间引用。

export interface Requirement {
  seq: number;
  name: string;
  platforms: string[];
  description: string;
  reason?: string;
}

export interface Extraction {
  project_name: string;
  delivery_date: string;
  client_contact: { name: string; contact_info: string };
  requirements: Requirement[];
}

export interface Dimension {
  name: string;
  score: number;
  max: number;
  comment: string;
}

export type IssueType = "ambiguity" | "missing_rule" | "dev_question" | "global";

export interface Issue {
  seq: number;            // 0 = 全局问题
  type: IssueType;
  priority: "高" | "中" | "低";
  quote: string;
  problem: string;
  rewrite: string;        // 保留：AI 思考链局部输出，前端 UI 不直接展示
  checklist_item?: string; // 引用的清单编号（"#1" - "#13" / "#G" - "#K"）；用于代码侧后置校验
}

/* ---------- audit_table（13 项强制审查） ---------- */

export type AuditVerdict = "pass" | "fail" | "n-a";

/**
 * 一条审查行：(seq, checklist) 唯一定位一项审查结果。
 * - 每条需求产出 13 行（#1-#13）
 * - 全局产出 5 行（#G/#H/#I/#J/#K，seq=0）
 * 共 N×13+5 行，详见 spec §3.2。
 */
export interface AuditEntry {
  seq: number;          // 0 = 全局；正整数 = 对应需求 seq
  checklist: string;    // "#1"-"#13" / "#G"-"#K"
  verdict: AuditVerdict;
  evidence: string;     // ≤ 50 字符
}

export interface Scoring {
  total_score: number;
  grade: string;
  grade_label: string;
  dimensions: Dimension[];
  verdict: string;
  issues: Issue[];
}

/* ---------- 一键优化 / 合议相关 ---------- */

export interface RequirementProposal {
  seq: number;                       // 必须等于该 proposal 改写的原 requirement.seq
  proposed: { name: string; description: string; reason: string };
  related_issue_ids: number[];       // 应用了哪些 issues（数组下标）
  notes: string;                     // dev_question 类必填假设说明；其他可填空字符串
}

export type ReviewStatus = "pending" | "accepted" | "edited" | "rejected";

export interface ProposalReview {
  seq: number;
  status: ReviewStatus;
  finalContent?: { name: string; description: string; reason: string };
  preEditSnapshot?: {
    status: ReviewStatus;
    finalContent?: { name: string; description: string; reason: string };
  };
}

export interface FullResult {
  extraction: Extraction;
  audit_table?: AuditEntry[];         // ← NEW: 旧 runlog 不带，可选
  scoring: Scoring;
  proposals: RequirementProposal[];
  meta?: {
    docLength?: number;
    clipped?: boolean;
    truncated?: boolean;
    model?: string;
    runId?: string;
  };
}
