// lib/domain/aggregator.ts
import type { DetectionReport, ExtractedDoc, Issue, RequirementGroup, Severity } from "./types";

const SEVERITY_ORDER: Record<Severity, number> = { high: 0, mid: 1, low: 2 };

export interface AggregatorMeta {
  llm_calls: number;
  elapsed_ms: number;
}

export function aggregateReport(
  doc: ExtractedDoc,
  issues: Issue[],
  meta: AggregatorMeta
): DetectionReport {
  // 拆分 cross / single
  const globalWarnings = issues.filter((i) => i.scope === "cross");
  const singleIssues = issues.filter((i) => i.scope === "single");

  // 按 seq 分组
  const groupsBySeq = new Map<number, Issue[]>();
  for (const i of singleIssues) {
    for (const seq of i.affected_seqs) {
      if (!groupsBySeq.has(seq)) groupsBySeq.set(seq, []);
      groupsBySeq.get(seq)!.push(i);
    }
  }

  const requirement_groups: RequirementGroup[] = doc.requirements.map((req) => {
    const groupIssues = (groupsBySeq.get(req.seq) ?? [])
      .slice()
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    const counts = { high: 0, mid: 0, low: 0 };
    for (const i of groupIssues) counts[i.severity]++;
    return {
      seq: req.seq,
      name: req.name,
      // 落 description / reason / platforms 让 UI 能展示售前自己写的需求内容,
      // 不再依赖 issues 数组 (D2-D10 砍后永远空)
      description: req.description,
      reason: req.reason,
      platforms: req.platforms,
      issues: groupIssues,
      severity_counts: counts,
    };
  });

  // 全局 severity_counts（含 cross + single 全部）
  const totalCounts = { high: 0, mid: 0, low: 0 };
  for (const i of issues) totalCounts[i.severity]++;

  return {
    project_name: doc.project_name,
    delivery_date: doc.delivery_date,
    client_contact: doc.client_contact,
    global_warnings: globalWarnings.slice().sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]),
    requirement_groups,
    meta: {
      total_issues: issues.length,
      severity_counts: totalCounts,
      elapsed_ms: meta.elapsed_ms,
      llm_calls: meta.llm_calls,
      detector_versions: {
        D1_numeric_consistency: "v1.0",
      },
    },
  };
}
