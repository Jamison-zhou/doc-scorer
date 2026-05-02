// lib/domain/detectors/d5_boundary.ts
import type { Issue, Requirement } from "../types";
import type { D5BoundaryDict } from "./types";

/**
 * D5 边界处理缺失检测器。
 * spec §3.5：根据需求描述中的动词类型,推断需求是否需要说明边界场景:
 *   - 子类型 1 empty_data:含读取动词(查询/显示...)但未提空数据处理
 *   - 子类型 2 failure:含写入动词(保存/提交...)但未提失败处理
 *   - 子类型 3 concurrency:写入 + 多用户场景但未提幂等
 * 严重度：高。每子类型最多一条 issue。
 */
export function detectD5Boundary(req: Requirement, dict: D5BoundaryDict): Issue[] {
  const text = `${req.name}\n${req.description}\n${req.reason}`;
  const issues: Issue[] = [];

  const hasAny = (kws: string[]): boolean => kws.some((kw) => text.includes(kw));

  // 子类型 1: empty_data
  if (hasAny(dict.read_verbs) && !hasAny(dict.empty_data_keywords)) {
    issues.push({
      id: `D5_boundary_handling_${req.seq}_empty_data`,
      detector: "D5_boundary_handling",
      severity: "high",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: snippetForVerb(text, dict.read_verbs),
      message: "未说明数据为空时的处理(占位文案/默认值/提示)",
    });
  }

  // 子类型 2: failure
  if (hasAny(dict.write_verbs) && !hasAny(dict.failure_keywords)) {
    issues.push({
      id: `D5_boundary_handling_${req.seq}_failure`,
      detector: "D5_boundary_handling",
      severity: "high",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: snippetForVerb(text, dict.write_verbs),
      message: "未说明操作失败时的处理(异常/超时/重试/回滚/降级)",
    });
  }

  // 子类型 3: concurrency
  if (
    hasAny(dict.write_verbs) &&
    hasAny(dict.multiuser_indicators) &&
    !hasAny(dict.concurrency_keywords)
  ) {
    issues.push({
      id: `D5_boundary_handling_${req.seq}_concurrency`,
      detector: "D5_boundary_handling",
      severity: "high",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: snippetForVerb(text, dict.multiuser_indicators),
      message: "多用户场景未说明并发/重复提交/幂等处理",
    });
  }

  return issues;
}

function snippetForVerb(text: string, keywords: string[]): string {
  for (const kw of keywords) {
    const idx = text.indexOf(kw);
    if (idx >= 0) {
      const start = Math.max(0, idx - 12);
      const end = Math.min(text.length, idx + kw.length + 12);
      return (start > 0 ? "..." : "") + text.slice(start, end) + (end < text.length ? "..." : "");
    }
  }
  return "";
}
