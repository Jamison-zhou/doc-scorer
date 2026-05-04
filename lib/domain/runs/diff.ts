/**
 * lib/domain/runs/diff.ts —— 两次 run 的 issue 对比 (rerun 后看改动)
 *
 * 配对策略:detector + affected_seqs + evidence 前 30 字 形成 fingerprint。
 * Issue.id 是 detector 内部生成,跨 run 不稳定;指纹兜底。
 *
 * 输出:
 *   - added:    新出现的 issue (上次没,这次有 — 改写后引入新问题)
 *   - removed:  消失的 issue (上次有,这次没 — 改写有效)
 *   - persisted: 仍在的 issue (上次有,这次还有 — 没改/改了但没解决)
 *
 * 同时返回 severity 增减汇总,方便 UI 一目了然。
 */

import type { Issue, Severity } from "../types";

export interface IssueDiff {
  added: Issue[];
  removed: Issue[];
  persisted: Issue[];
  summary: {
    delta_total: number;
    delta_high: number;
    delta_mid: number;
    delta_low: number;
    added_count: number;
    removed_count: number;
    persisted_count: number;
  };
}

function fingerprint(i: Issue): string {
  return `${i.detector}:${(i.affected_seqs ?? []).join(",")}:${(i.evidence ?? "").slice(0, 30)}`;
}

function sevDelta(arr: Issue[], sev: Severity): number {
  return arr.filter((i) => i.severity === sev).length;
}

export function diffIssues(current: Issue[], previous: Issue[]): IssueDiff {
  const prevMap = new Map(previous.map((i) => [fingerprint(i), i]));
  const curMap = new Map(current.map((i) => [fingerprint(i), i]));

  const added: Issue[] = [];
  const persisted: Issue[] = [];
  for (const [fp, i] of curMap) {
    if (prevMap.has(fp)) persisted.push(i);
    else added.push(i);
  }
  const removed: Issue[] = [];
  for (const [fp, i] of prevMap) {
    if (!curMap.has(fp)) removed.push(i);
  }

  const delta_high = sevDelta(added, "high") - sevDelta(removed, "high");
  const delta_mid = sevDelta(added, "mid") - sevDelta(removed, "mid");
  const delta_low = sevDelta(added, "low") - sevDelta(removed, "low");

  return {
    added,
    removed,
    persisted,
    summary: {
      delta_total: added.length - removed.length,
      delta_high,
      delta_mid,
      delta_low,
      added_count: added.length,
      removed_count: removed.length,
      persisted_count: persisted.length,
    },
  };
}

/** 把一份 DetectionReport 的所有 issue 拍平成 list (含 global_warnings + 各 group.issues) */
export function flattenReport(report: { global_warnings?: Issue[]; requirement_groups?: Array<{ issues?: Issue[] }> }): Issue[] {
  const out: Issue[] = [...(report.global_warnings ?? [])];
  for (const g of report.requirement_groups ?? []) {
    if (Array.isArray(g.issues)) out.push(...g.issues);
  }
  return out;
}
