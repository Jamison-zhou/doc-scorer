export const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export interface DetectRunAccessRef {
  user_id: string;
}

export interface DetectRunResponseRef {
  id: string;
  status: string;
  stage?: string | null;
  started_at?: Date | null;
  completed_at?: Date | null;
  total_issues?: number | null;
  high_count?: number | null;
  mid_count?: number | null;
  low_count?: number | null;
  llm_calls?: number | null;
  total_tokens_input?: number | null;
  total_tokens_output?: number | null;
  detection_report?: unknown;
  error_message?: string | null;
  file: { filename: string };
}

export interface DetectRouteBlocker {
  status: 403;
  body: {
    error: "FORBIDDEN";
    message: string;
  };
}

export function getDetectRunAccessBlocker({
  run,
  userId,
  role,
}: {
  run: DetectRunAccessRef;
  userId: string;
  role?: string | null;
}): DetectRouteBlocker | null {
  if (run.user_id === userId || role === "admin") return null;

  return {
    status: 403,
    body: { error: "FORBIDDEN", message: "无权访问该记录" },
  };
}

export function getDetectDeleteBlocker({
  run,
  userId,
}: {
  run: DetectRunAccessRef;
  userId: string;
}): DetectRouteBlocker | null {
  if (run.user_id === userId) return null;

  return {
    status: 403,
    body: { error: "FORBIDDEN", message: "无权删除该记录" },
  };
}

export function buildDetectRunResponseBody(run: DetectRunResponseRef): Record<string, unknown> {
  const base = {
    runId: run.id,
    status: run.status,
    filename: run.file.filename,
  };

  switch (run.status) {
    case "queued":
      return { ...base, stage: run.stage ?? null };
    case "running":
      return {
        ...base,
        started_at: run.started_at?.toISOString() ?? null,
        stage: run.stage ?? null,
      };
    case "completed":
      return {
        ...base,
        started_at: run.started_at?.toISOString() ?? null,
        completed_at: run.completed_at?.toISOString() ?? null,
        total_issues: run.total_issues ?? 0,
        severity: {
          high: run.high_count ?? 0,
          mid: run.mid_count ?? 0,
          low: run.low_count ?? 0,
        },
        llm_calls: run.llm_calls ?? 0,
        total_tokens_input: run.total_tokens_input ?? 0,
        total_tokens_output: run.total_tokens_output ?? 0,
        report: run.detection_report,
      };
    case "failed":
      return {
        ...base,
        completed_at: run.completed_at?.toISOString() ?? null,
        error_message: run.error_message ?? "(no error message)",
      };
    default:
      return base;
  }
}
