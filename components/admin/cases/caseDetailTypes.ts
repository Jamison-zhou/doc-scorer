import type { RequirementsBreakdown } from "@/lib/domain/requirementsBreakdown";

export type Outcome = "draft" | "standard" | "custom" | "failed";

export interface SimpleUser {
  id: string;
  name: string;
  email: string | null;
}

export interface CaseData {
  id: string;
  title: string;
  client_name: string | null;
  outcome: Outcome;
  outcome_note: string | null;
  manual_requirement: string | null;
  source: "auto" | "manual";
  created_at: string;
  updated_at: string;
  last_accessed_at: string | null;
  archived_at: string | null;
  owner: SimpleUser | null;
  ownerCandidates: SimpleUser[];
  standard_module: { id: string; name: string; version: string } | null;
  requirement_theme: string | null;
  requirement_run: {
    id: string;
    status: string;
    completed_at: string | null;
    high_count: number | null;
    mid_count: number | null;
    low_count: number | null;
    total_issues: number | null;
    project_name: string | null;
    file: { id: string; filename: string; uploaded_at: string } | null;
    user: { id: string; name: string; email: string | null } | null;
  } | null;
  solution: {
    id: string;
    title: string;
    body: string | null;
    source: string;
    created_at: string;
    file: { id: string; filename: string; uploaded_at: string } | null;
  } | null;
  reviewer: SimpleUser | null;
  requirements_breakdown: RequirementsBreakdown | null;
  breakdown_generated_at: string | null;
  breakdown_generated_by: string | null;
}

export interface EditFields {
  title: string;
  client_name: string;
}
