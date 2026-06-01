import type { RequirementsBreakdown } from "@/lib/domain/requirementsBreakdown";

export interface BreakdownGenerateRequest {
  url: string;
  method?: "POST" | "PUT";
  body?: unknown;
}

export function buildBreakdownGenerateRequest({
  generateRequest,
  caseId,
}: {
  generateRequest?: BreakdownGenerateRequest;
  caseId?: string;
}): { url: string; init: RequestInit } {
  if (generateRequest) {
    return {
      url: generateRequest.url,
      init: {
        method: generateRequest.method ?? "POST",
        headers: { "Content-Type": "application/json" },
        body: generateRequest.body ? JSON.stringify(generateRequest.body) : undefined,
      },
    };
  }
  if (caseId) {
    return {
      url: `/api/admin/cases/${caseId}/generate-breakdown`,
      init: { method: "POST" },
    };
  }
  throw new Error("BreakdownView 缺少 generateRequest 或 caseId");
}

export function extractBreakdownGenerateResult(
  body: {
    breakdown?: RequirementsBreakdown;
    output?: RequirementsBreakdown;
    error?: string;
    message?: string;
  },
  ok: boolean,
  status: number,
): RequirementsBreakdown {
  const result = body.breakdown ?? body.output;
  if (!ok || !result) throw new Error(body.message ?? body.error ?? `HTTP ${status}`);
  return result;
}

export function formatBreakdownGeneratedAt(at: string | null): string | null {
  return at ? at.slice(0, 16).replace("T", " ") : null;
}

export function renderBreakdownMarkdown(b: RequirementsBreakdown): string {
  const lines: string[] = [];
  lines.push(`# ${b.project_name} 需求清单`);
  lines.push(`基线版本: ${b.baseline_version}`);
  lines.push("");
  for (const it of b.breakdown) {
    lines.push(`## ${it.id}: ${it.title}`);
    lines.push(`**版本号:** ${it.version}`);
    lines.push("");
    lines.push(`**需求背景:** ${it.background}`);
    lines.push("");
    lines.push(`**需求概述:** ${it.overview}`);
    lines.push("");
    lines.push("**功能详情:**");
    lines.push(`- 模拟场景: ${it.scenarios}`);
    lines.push(`- 功能点:`);
    for (const fp of it.function_points) lines.push(`  - ${fp}`);
    lines.push("");
    lines.push("**优化建议与评估:**");
    lines.push(`- 思考与建议: ${it.optimization.suggestions}`);
    lines.push(`- 可行性评估: ${it.optimization.feasibility}`);
    lines.push("");
    if (it.exception_scenarios) {
      lines.push(`**异常场景:** ${it.exception_scenarios}`);
      lines.push("");
    }
    lines.push("**研发分工建议:**");
    for (const d of it.dev_assignments) {
      lines.push(`- ${d.module}:${d.task} - ${d.role_hint}`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }
  return lines.join("\n");
}

export function renderBreakdownHtml(b: RequirementsBreakdown): string {
  const parts: string[] = [];
  parts.push(`<h1>${escapeHtml(b.project_name)} 需求清单</h1>`);
  parts.push(`<p><b>基线版本:</b> ${escapeHtml(b.baseline_version)}</p>`);
  for (const it of b.breakdown) {
    parts.push(`<h2>${escapeHtml(it.id)}: ${escapeHtml(it.title)}</h2>`);
    parts.push(`<p><b>版本号:</b> ${escapeHtml(it.version)}</p>`);
    parts.push(`<p><b>需求背景:</b> ${escapeHtml(it.background)}</p>`);
    parts.push(`<p><b>需求概述:</b> ${escapeHtml(it.overview)}</p>`);
    parts.push(`<h3>功能详情</h3>`);
    parts.push(`<p><b>模拟场景:</b> ${escapeHtml(it.scenarios)}</p>`);
    parts.push(
      `<p><b>功能点:</b></p><ul>${it.function_points.map((fp) => `<li>${escapeHtml(fp)}</li>`).join("")}</ul>`,
    );
    parts.push(`<h3>优化建议与评估</h3>`);
    parts.push(`<p><b>思考与建议:</b> ${escapeHtml(it.optimization.suggestions)}</p>`);
    parts.push(`<p><b>可行性评估:</b> ${escapeHtml(it.optimization.feasibility)}</p>`);
    if (it.exception_scenarios) {
      parts.push(`<p><b>异常场景:</b> ${escapeHtml(it.exception_scenarios)}</p>`);
    }
    parts.push(`<h3>研发分工建议</h3>`);
    parts.push(`<ul>${it.dev_assignments
      .map((d) => `<li><b>${escapeHtml(d.module)}:</b> ${escapeHtml(d.task)} <code>${escapeHtml(d.role_hint)}</code></li>`)
      .join("")}</ul>`);
    parts.push(`<hr/>`);
  }
  return parts.join("\n");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
