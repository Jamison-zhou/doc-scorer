import type { DetectionReport, Issue, Severity } from "@/lib/domain/types";

const SEV_MD: Record<Severity, string> = { high: "HIGH", mid: "MEDIUM", low: "LOW" };

export function generateReportMarkdown(
  report: DetectionReport,
  filename: string,
  completedAt: string,
  runId: string,
): string {
  const lines: string[] = [];
  lines.push(`# ${report.project_name || filename}`);
  lines.push("");
  lines.push(`**来源**:${filename}  `);
  lines.push(`**run id**:\`${runId}\`  `);
  lines.push(`**完成于**:${completedAt}  `);
  lines.push(
    `**问题总数**:${report.meta.total_issues}(需修正 ${report.meta.severity_counts.high} · 建议修改 ${report.meta.severity_counts.mid} · 可优化 ${report.meta.severity_counts.low})`,
  );
  lines.push("");

  function renderIssue(i: Issue): void {
    lines.push(`### [${SEV_MD[i.severity]}] ${i.detector}`);
    lines.push(`*scope*: \`${i.scope}\` · seq: \`${i.affected_seqs.join(", ")}\``);
    lines.push("");
    lines.push(`**问题**:${i.message}`);
    lines.push("");
    if (i.evidence) {
      lines.push("**证据**:");
      lines.push("```");
      lines.push(i.evidence);
      lines.push("```");
      lines.push("");
    }
    if (i.suggestion) {
      lines.push(`**建议**:${i.suggestion}`);
      lines.push("");
    }
  }

  report.global_warnings.forEach(renderIssue);
  report.requirement_groups.forEach((g) => {
    if (g.issues.length === 0) return;
    lines.push(`## ${g.seq}. ${g.name} (${g.issues.length})`);
    lines.push("");
    g.issues.forEach(renderIssue);
  });

  return lines.join("\n");
}
