/**
 * lib/domain/issueDiff.ts
 *
 * 跨版本 issue 匹配算法 — 抽取自 CompareView.tsx,worker + UI 共用。
 *
 * join key: detector + scope + affected_seqs (排序) + message 前 80 字符
 * 理由: issue.id 是 UUID,同规则同位置在不同检测版本中不会复现同一 id,
 *        降级到内容哈希更稳健。
 */

import type { Issue } from "./types";
import type { DetectionReport } from "./types";

/** 计算单条 issue 的跨版本匹配 key */
export function issueKey(i: Issue): string {
  return [
    i.detector,
    i.scope,
    i.affected_seqs.slice().sort().join(","),
    i.message.slice(0, 80),
  ].join("|");
}

/** 从 DetectionReport 展平出所有 issues */
export function flattenIssues(report: DetectionReport): Issue[] {
  return [
    ...report.global_warnings,
    ...report.requirement_groups.flatMap((g) => g.issues),
  ];
}

export interface IssueDiffResult {
  /** 上版有 / 本版无 (已解决) */
  resolved: Issue[];
  /** 两版都有 (仍在) */
  unchanged: Issue[];
  /** 上版无 / 本版有 (新引入) */
  introduced: Issue[];
}

/**
 * 计算两版报告的 issue 差异。
 *
 * @param oldReport 旧版检测报告
 * @param newReport 新版检测报告
 */
export function buildIssueDiff(
  oldReport: DetectionReport,
  newReport: DetectionReport,
): IssueDiffResult {
  const allOld = flattenIssues(oldReport);
  const allNew = flattenIssues(newReport);

  const oldKeys = new Set(allOld.map(issueKey));
  const newKeys = new Set(allNew.map(issueKey));

  const resolved: Issue[] = [];
  const unchanged: Issue[] = [];
  const introduced: Issue[] = [];

  for (const issue of allOld) {
    if (!newKeys.has(issueKey(issue))) resolved.push(issue);
  }
  for (const issue of allNew) {
    if (oldKeys.has(issueKey(issue))) unchanged.push(issue);
    else introduced.push(issue);
  }

  return { resolved, unchanged, introduced };
}

/**
 * 计算采纳率: (上版有 / 本版没有的 issue 数) / 上版总 issue 数
 * 上版无任何 issue 时返回 null (无意义计算)。
 */
export function computeAdoptionRate(
  oldReport: DetectionReport,
  newReport: DetectionReport,
): number | null {
  const allOld = flattenIssues(oldReport);
  if (allOld.length === 0) return null;

  const { resolved } = buildIssueDiff(oldReport, newReport);
  return resolved.length / allOld.length;
}
