export interface DiffResp {
  has_previous: boolean;
  previous?: { id: string; completed_at: string | null };
  diff?: {
    summary: {
      delta_total: number;
      delta_high: number;
      delta_mid: number;
      delta_low: number;
      added_count: number;
      removed_count: number;
      persisted_count: number;
    };
    added: Array<{ id: string; detector: string; severity: string; message: string }>;
    removed: Array<{ id: string; detector: string; severity: string; message: string }>;
  };
}

export interface ConvertResp {
  ok?: boolean;
  id?: string;
  status?: string;
  error?: string;
  message?: string;
}

export interface RunActionsProps {
  runId: string;
  totalIssues?: number | null;
  isCompleted?: boolean;
  canConvert?: boolean;
}

export type BusyState = "diff" | "rerun" | "convert" | null;

export type PreviewMode =
  | { kind: "loading" }
  | { kind: "pdf"; blobUrl: string; filename: string }
  | { kind: "docx"; buffer: ArrayBuffer; filename: string }
  | { kind: "error"; message: string };
