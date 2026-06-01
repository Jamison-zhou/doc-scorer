import type { RunLogsStats, RunLogsStatusCounts } from "./runLogsTableModel";

export interface RunLogsRow {
  id: string;
  started_at: string | null;
  completed_at: string | null;
  user_name: string;
  user_email: string;
  user_id: string;
  filename: string;
  status: string;
  high_count: number | null;
  mid_count: number | null;
  low_count: number | null;
  llm_calls: number | null;
  tokens_input: number | null;
  tokens_output: number | null;
  error_message: string | null;
  version_number?: number | null;
  verification_report?: boolean | null;
  score?: number | null;
  grade?: string | null;
}

export type RunLogsStatsData = RunLogsStats;
export type RunLogsCounts = RunLogsStatusCounts;

export interface RunLogsListResp {
  items: RunLogsRow[];
  page: number;
  pageSize: number;
  total: number;
  counts: RunLogsCounts;
}

export interface RunLogsUsersResp {
  users: Array<{ id: string; name: string }>;
}
