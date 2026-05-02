// lib/domain/detectors/d3_closedLoop.ts
import type { LLMClient } from "@/lib/platform/llm";
import type { Issue, Requirement } from "../types";

export const D3_SYSTEM_PROMPT = `你是一个需求审查员,专门判断单条需求描述是否"逻辑闭环"。

"闭环"定义:以下 4 个问题在 name/description/reason 中都能找到答案
  1. 谁触发?(操作主体明确)
  2. 什么时候触发?(触发条件/场景明确)
  3. 触发后系统做什么?(行为明确)
  4. 行为完成后用户/系统状态如何?(结果明确)

任一问题没有答案 → 不闭环。

只输出 JSON,schema:
{
  "closed_loop": true | false,
  "missing_aspects": ["trigger" | "actor" | "behavior" | "result"],
  "evidence": "为什么这样判断(≤50字)"
}

不要输出任何额外文字,不要包裹 markdown 代码块。`;

interface D3Response {
  closed_loop: boolean;
  missing_aspects: Array<"trigger" | "actor" | "behavior" | "result">;
  evidence: string;
}

function buildUserPrompt(req: Requirement): string {
  return `需求 #seq=${req.seq}:
名称:${req.name}
描述:${req.description}
原因:${req.reason}`;
}

export async function runD3OnRequirement(req: Requirement, llm: LLMClient): Promise<Issue[]> {
  const result = await llm.call<D3Response>({
    system: D3_SYSTEM_PROMPT,
    user: buildUserPrompt(req),
    jsonSchema: { type: "object" },
    temperature: 0,
    traceContext: { stage: "d3", seq: req.seq },
  });

  if (!result.json || typeof result.json !== "object") {
    throw new Error(`D3: LLM did not return JSON for seq=${req.seq}`);
  }

  const json = result.json;
  if (json.closed_loop !== false) return [];

  const aspects = Array.isArray(json.missing_aspects) ? json.missing_aspects : [];
  return [{
    id: `D3_closed_loop_${req.seq}`,
    detector: "D3_closed_loop",
    severity: "high",
    scope: "single",
    affected_seqs: [req.seq],
    evidence: typeof json.evidence === "string" ? json.evidence : "",
    message: `逻辑不闭环:缺失 ${aspects.length > 0 ? aspects.join("/") : "未知"} 维度`,
  }];
}

export async function runD3Batch(reqs: Requirement[], llm: LLMClient): Promise<Issue[]> {
  const settled = await Promise.allSettled(reqs.map((r) => runD3OnRequirement(r, llm)));
  const issues: Issue[] = [];
  for (const s of settled) {
    if (s.status === "fulfilled") issues.push(...s.value);
    // rejected → 静默吞,降级
  }
  return issues;
}
