export type PatternStatus = "pending" | "promoted" | "rejected";

export interface ModuleRow {
  id: string;
  name: string;
  version: string;
  description: string;
  is_active: boolean;
  promoted_at: string;
  promoted_by: string;
  candidate_topic: string | null;
  usage_count: number;
  last_used_at: string | null;
  owner_name: string | null;
}

export interface CandidateRow {
  id: string;
  name: string;
  topic: string;
  reuse_count: number;
  industries: string[] | null;
  status: PatternStatus;
  source_files_count: number;
  created_at: string;
  promoted_to: string | null;
}

export interface ModuleListResp {
  items: ModuleRow[];
}

export interface CandidateListResp {
  items: CandidateRow[];
}

export interface StandardModulesPanelProps {
  initialModules: ModuleRow[];
  initialCandidates: CandidateRow[];
  pendingCount: number;
  activeModuleCount: number;
}

export type TabKey = "modules" | "candidates";
export type DrawerState =
  | { kind: "module"; id: string }
  | { kind: "candidate"; id: string };
export type ModuleSortKey = "usage_count" | "promoted_at";
export type SortDir = "asc" | "desc";
