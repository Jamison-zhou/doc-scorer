export interface ConversionRunForValidation {
  status: string;
  total_issues: number | null;
  extracted_text: string | null;
}

export interface ConversionProjectNameSource {
  project_name: string | null;
  detection_report: unknown;
}

export interface ConversionRunBlocker {
  status: 400;
  body: {
    error: "RUN_NOT_COMPLETED" | "RUN_HAS_ISSUES" | "NO_SOURCE_TEXT";
    message: string;
  };
}

export interface ConversionListRecord {
  id: string;
  run_id: string;
  status: string;
  created_at: Date;
  completed_at: Date | null;
  error_message: string | null;
  user: unknown;
  run: {
    project_name: string | null;
    file: { filename: string | null } | null;
  } | null;
}

export function readConversionRunId(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;

  const runId = (body as Record<string, unknown>).runId;
  return typeof runId === "string" && runId.trim().length > 0 ? runId.trim() : null;
}

export function getConversionSourceText(run: Pick<ConversionRunForValidation, "extracted_text">): string {
  return run.extracted_text ?? "";
}

export function getConversionRunBlocker(run: ConversionRunForValidation): ConversionRunBlocker | null {
  if (run.status !== "completed") {
    return {
      status: 400,
      body: { error: "RUN_NOT_COMPLETED", message: "只能转换已完成的检测记录" },
    };
  }

  const totalIssues = run.total_issues ?? 0;
  if (totalIssues !== 0) {
    return {
      status: 400,
      body: {
        error: "RUN_HAS_ISSUES",
        message: `本份文档还有 ${totalIssues} 个问题未修复, 请先让售前修完再转换`,
      },
    };
  }

  if (getConversionSourceText(run).trim().length < 50) {
    return {
      status: 400,
      body: {
        error: "NO_SOURCE_TEXT",
        message: "本检测记录没存全文(旧数据), 请重新检测后再转换",
      },
    };
  }

  return null;
}

export function getConversionProjectName(run: ConversionProjectNameSource): string {
  if (run.project_name) return run.project_name;

  if (run.detection_report && typeof run.detection_report === "object" && !Array.isArray(run.detection_report)) {
    const projectName = (run.detection_report as Record<string, unknown>).project_name;
    if (typeof projectName === "string") return projectName;
  }

  return "(未知)";
}

export function parseConversionListParams(url: URL): {
  page: number;
  take: number;
  skip: number;
} {
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const take = Math.min(
    50,
    Math.max(10, parseInt(url.searchParams.get("take") ?? "20", 10) || 20),
  );

  return {
    page,
    take,
    skip: (page - 1) * take,
  };
}

export function toConversionListItem(item: ConversionListRecord) {
  return {
    id: item.id,
    run_id: item.run_id,
    status: item.status,
    project_name: item.run?.project_name ?? null,
    filename: item.run?.file?.filename ?? null,
    user: item.user,
    created_at: item.created_at.toISOString(),
    completed_at: item.completed_at?.toISOString() ?? null,
    error_message: item.error_message,
  };
}
