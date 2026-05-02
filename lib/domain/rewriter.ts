import type { LLMClient } from "@/lib/platform/llm";
import type { DetectionReport, Issue } from "./types";

/** 批量大小：5-10 之间（spec §2.3）。10 是上限以避免 LLM 上下文过长。 */
export const BATCH_SIZE = 10;

export const REWRITER_SYSTEM_PROMPT = `你是售前需求确认单改写助手。
输入是一批已检测出的 issue，每个 issue 包含:
- id：唯一标识（用于回写）
- detector：检测器编号
- severity：严重度（high/mid/low）
- evidence：原文证据
- message：问题描述

任务：为每个 issue 生成一条具体可落地的"改写建议"（suggestion），指出该如何修改原文。
要求：
- 每条 suggestion ≤ 80 字
- 不要照搬 message，要给出具体改法
- 如果是数值类问题，提示具体填什么数字/单位
- 如果是模糊词，提示替换为什么具体表述

只输出 JSON，schema:
{
  "suggestions": [
    { "id": "<issue.id>", "suggestion": "<改写建议>" },
    ...
  ]
}

不要输出额外文字，不要包裹 markdown 代码块。`;

interface RewriteResponse {
  suggestions: Array<{ id: string; suggestion: string }>;
}

function collectAllIssues(report: DetectionReport): Issue[] {
  const all: Issue[] = [...report.global_warnings];
  for (const g of report.requirement_groups) all.push(...g.issues);
  return all;
}

function buildUserPrompt(batch: Issue[]): string {
  const payload = batch.map((i) => ({
    id: i.id,
    detector: i.detector,
    severity: i.severity,
    evidence: i.evidence,
    message: i.message,
  }));
  return `请为以下 ${batch.length} 条 issue 生成改写建议：\n\n${JSON.stringify(payload, null, 2)}`;
}

async function callRewriteBatch(batch: Issue[], llm: LLMClient): Promise<Map<string, string>> {
  try {
    const result = await llm.call<RewriteResponse>({
      system: REWRITER_SYSTEM_PROMPT,
      user: buildUserPrompt(batch),
      jsonSchema: { type: "object" },
      temperature: 0,
      traceContext: { stage: "rewrite" },
    });
    if (!result.json || !Array.isArray(result.json.suggestions)) return new Map();
    const m = new Map<string, string>();
    for (const s of result.json.suggestions) {
      if (typeof s.id === "string" && typeof s.suggestion === "string") {
        m.set(s.id, s.suggestion);
      }
    }
    return m;
  } catch {
    // 降级：整批失败 → 返回空 Map（不写 suggestion）
    return new Map();
  }
}

/**
 * Stage 5 — 为 DetectionReport 中的所有 issue 写入 suggestion（in-place）。
 * spec §2.2 Stage 5。
 */
export async function applyRewrites(
  report: DetectionReport,
  llm: LLMClient
): Promise<void> {
  const allIssues = collectAllIssues(report);
  if (allIssues.length === 0) return;

  const merged = new Map<string, string>();
  let succeededBatches = 0;
  for (let i = 0; i < allIssues.length; i += BATCH_SIZE) {
    const batch = allIssues.slice(i, i + BATCH_SIZE);
    const m = await callRewriteBatch(batch, llm);
    if (m.size > 0) succeededBatches += 1;
    for (const [id, sug] of m) merged.set(id, sug);
  }

  // in-place 写回
  for (const issue of report.global_warnings) {
    const sug = merged.get(issue.id);
    if (sug) issue.suggestion = sug;
  }
  for (const group of report.requirement_groups) {
    for (const issue of group.issues) {
      const sug = merged.get(issue.id);
      if (sug) issue.suggestion = sug;
    }
  }

  report.meta.llm_calls += succeededBatches;
}
