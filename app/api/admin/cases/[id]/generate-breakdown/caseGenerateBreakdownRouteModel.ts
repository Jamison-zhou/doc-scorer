export interface CaseBreakdownRequirementRun {
  extracted_text?: string | null;
  detection_report?: unknown;
}

export interface CaseBreakdownSource {
  title?: string;
  manual_requirement?: string | null;
  requirement_run?: CaseBreakdownRequirementRun | null;
}

export interface CaseBreakdownUser {
  email?: string | null;
  name?: string | null;
}

export function getCaseBreakdownSourceText(projectCase: CaseBreakdownSource) {
  return projectCase.requirement_run?.extracted_text ?? projectCase.manual_requirement ?? "";
}

export function hasUsableCaseBreakdownSourceText(sourceText: string) {
  return sourceText.trim().length >= 50;
}

export function getCaseBreakdownProjectName(projectCase: CaseBreakdownSource & { title: string }) {
  const report = projectCase.requirement_run?.detection_report;
  const reportProjectName =
    report && typeof report === "object" && !Array.isArray(report)
      ? (report as Record<string, unknown>).project_name
      : null;

  return typeof reportProjectName === "string" ? reportProjectName : projectCase.title;
}

export function buildCaseBreakdownNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildCaseBreakdownNoSourceTextBody() {
  return {
    error: "NO_SOURCE_TEXT",
    message: "无可用需求文本(run 没存全文 / manual 文本太短)",
  };
}

export function buildCaseBreakdownLlmNotConfiguredBody(error: unknown) {
  return {
    error: "LLM_NOT_CONFIGURED",
    message: error instanceof Error ? error.message : String(error),
  };
}

export function buildCaseBreakdownLlmFailedBody() {
  return {
    error: "LLM_FAILED",
    message: "LLM 综述生成失败,请重试或检查 LLM 配置",
  };
}

export function getCaseBreakdownGeneratedBy(user: CaseBreakdownUser) {
  return user.email ?? user.name ?? "admin";
}

export function buildCaseBreakdownUpdateData(
  breakdown: unknown,
  generatedBy: string,
  generatedAt = new Date(),
) {
  return {
    requirements_breakdown: breakdown as object,
    breakdown_generated_at: generatedAt,
    breakdown_generated_by: generatedBy,
  };
}

export function buildCaseBreakdownSuccessBody(breakdown: unknown) {
  return {
    ok: true,
    breakdown,
  };
}
