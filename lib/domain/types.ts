// lib/domain/types.ts

export type Platform = "web" | "mobile" | "admin-app" | "device" | "web-ordering";

export type Severity = "high" | "mid" | "low";

export type DetectorId =
  | "D1_numeric_consistency"
  | "D2_term_drift"
  | "D3_closed_loop"
  | "D4_vague_word"
  | "D5_boundary_handling"
  | "D6_device_spec"
  | "D7_platform_consistency"
  | "D10_empty_reason";

export type IssueScope = "single" | "cross";

export interface Requirement {
  seq: number;
  name: string;
  platforms: Platform[];
  description: string;
  reason: string;
}

export interface ExtractedDoc {
  project_name: string;
  delivery_date?: string;
  client_contact?: { name: string; contact_info: string };
  requirements: Requirement[];
}

export interface Issue {
  id: string;
  detector: DetectorId;
  severity: Severity;
  scope: IssueScope;
  affected_seqs: number[];
  evidence: string;
  message: string;
  suggestion?: string;
  status?: "open" | "accepted" | "ignored" | "fixed"; // v2 用
}

export interface RequirementGroup {
  seq: number;
  name: string;
  /** 售前在 docx 里写的需求描述正文 (extractor 抽出); 老数据可能没有此字段 */
  description?: string;
  /** 售前写的需求背景 / 原因; 老数据可能没有 */
  reason?: string;
  /** 涉及哪些端; 老数据可能没有 */
  platforms?: Platform[];
  issues: Issue[];
  severity_counts: { high: number; mid: number; low: number };
}

export interface DetectionReport {
  project_name: string;
  delivery_date?: string;
  client_contact?: { name: string; contact_info: string };
  global_warnings: Issue[];
  requirement_groups: RequirementGroup[];
  meta: {
    total_issues: number;
    severity_counts: { high: number; mid: number; low: number };
    elapsed_ms: number;
    llm_calls: number;
    detector_versions: Partial<Record<DetectorId, string>>;
  };
  publishing_status?: {
    target_system?: "yunxiao";
    pushed_at?: string;
    work_items?: string[];
  };
}
