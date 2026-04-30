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
  seq: number; // 0 = 全局问题
  type: IssueType;
  priority: "高" | "中" | "低";
  quote: string;
  problem: string;
  rewrite: string;
}

export interface Scoring {
  total_score: number;
  grade: string;
  grade_label: string;
  dimensions: Dimension[];
  verdict: string;
  issues: Issue[];
}

export interface FullResult {
  extraction: Extraction;
  scoring: Scoring;
}

/* ---------- 一键优化相关 ---------- */

export interface RequirementRewrite {
  seq: number;
  name: string;
  description: string;
  reason: string;
  applied_issue_ids?: number[]; // 该需求应用了哪些 issue（数组下标）
  notes?: string; // AI 备注（如假设/未能改写的部分）
}

export interface OptimizeResult {
  rewrites: RequirementRewrite[];
  skipped_issue_ids?: number[]; // AI 跳过未应用的 issue（如 dev_question 信息不足）
  global_recommendations?: string[]; // 不能 mapping 到具体需求的全局改进建议
}

