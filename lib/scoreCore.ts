/**
 * 评分核心逻辑——从纯文本到结构化结果。
 *
 * 主流程从 /api/score 调用（输入是上传的 docx → 解析后的纯文本）；
 * 复评流程从 /api/rescore 调用（输入是用户编辑后的 requirements 合成的"虚拟文档文本"），
 * 让 AI 走同一个 SKILL 路径，保证评分标准一致。
 */

import OpenAI from "openai";
import { getSystemPrompt, buildUserMessage } from "@/lib/scorePrompt";
import { hashPrompt, type RunLog } from "@/lib/runLog";

const client = new OpenAI({
  apiKey: process.env.AI_API_KEY!,
  ...(process.env.AI_BASE_URL ? { baseURL: process.env.AI_BASE_URL } : {}),
});

const DEFAULT_MODEL = "moonshot-v1-128k";
export const RESPONSE_BUDGET = 8000;
export const PROMPT_OVERHEAD = 3000;
export const TEMPERATURE = 0;
export const SEED = 42;

export function modelContextWindow(model: string): number {
  const m = model.match(/-(\d+)k/i);
  return m ? Number(m[1]) * 1000 : 8000;
}

export function clipDoc(text: string, charBudget: number): string {
  if (text.length <= charBudget) return text;
  const head = Math.floor(charBudget * 0.7);
  const tail = charBudget - head - 80;
  return `${text.slice(0, head)}\n\n[... 文档过长，已截取头尾，省略中间约 ${
    text.length - head - tail
  } 字符 ...]\n\n${text.slice(-tail)}`;
}

export function tryParseJson(s: string): { value: unknown; strategy: "direct" | "salvaged" } | null {
  try {
    return { value: JSON.parse(s), strategy: "direct" };
  } catch {
    /* fall through */
  }
  const m = s.match(/\{[\s\S]*\}/);
  const candidate = m ? m[0] : s;
  for (let cut = candidate.length; cut > 50; cut -= Math.max(1, Math.floor(cut / 200))) {
    const head = candidate.slice(0, cut);
    const trimmed = head.replace(/[,\s]+$/, "");
    let opens = 0,
      closes = 0,
      sqOpens = 0,
      sqCloses = 0,
      inStr = false,
      esc = false;
    for (const ch of trimmed) {
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === "\\") {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;
      if (ch === "{") opens++;
      else if (ch === "}") closes++;
      else if (ch === "[") sqOpens++;
      else if (ch === "]") sqCloses++;
    }
    if (inStr) continue;
    const closing =
      "]".repeat(Math.max(0, sqOpens - sqCloses)) + "}".repeat(Math.max(0, opens - closes));
    try {
      return { value: JSON.parse(trimmed + closing), strategy: "salvaged" };
    } catch {
      /* keep cutting */
    }
  }
  return null;
}

export interface ScoreOutcome {
  ok: true;
  result: unknown;
  log: Partial<RunLog>;
  truncated: boolean;
}

export interface ScoreFailure {
  ok: false;
  status: number;
  error: string;
  log: Partial<RunLog>;
}

/**
 * 跑一次完整的 AI 评分。输入是已经准备好的纯文本（来自 docx 解析 或 由复评时合成）。
 * 返回 result + 部分 RunLog 字段（不含 file 信息——由调用方填）。
 */
export async function scoreDocText(docText: string): Promise<ScoreOutcome | ScoreFailure> {
  const partialLog: Partial<RunLog> = {};

  if (!docText.trim()) {
    return {
      ok: false,
      status: 400,
      error: "文档内容为空",
      log: { error: "empty doc text" },
    };
  }

  const model = process.env.AI_MODEL ?? DEFAULT_MODEL;
  const ctx = modelContextWindow(model);
  const inputTokenBudget = Math.max(2000, ctx - RESPONSE_BUDGET - PROMPT_OVERHEAD);
  const charBudget = inputTokenBudget * 2;
  const clipped = clipDoc(docText, charBudget);

  partialLog.doc = {
    length: docText.length,
    clipped: clipped.length < docText.length,
    clippedLength: clipped.length,
  };

  let systemPrompt: string;
  try {
    systemPrompt = getSystemPrompt();
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      status: 500,
      error: `读取 skill 失败：${m}`,
      log: { error: `getSystemPrompt failed: ${m}` },
    };
  }

  const userMessage = buildUserMessage(clipped);
  partialLog.prompts = {
    systemHash: hashPrompt(systemPrompt),
    system: systemPrompt,
    user: userMessage,
  };

  const aiStart = Date.now();
  const completion = await client.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    temperature: TEMPERATURE,
    seed: SEED,
    max_tokens: RESPONSE_BUDGET,
    response_format: { type: "json_object" },
  });

  const choice = completion.choices[0];
  const raw = choice.message.content ?? "";
  const finishReason = choice.finish_reason;
  const truncated = finishReason === "length";

  partialLog.ai = {
    model,
    contextWindow: ctx,
    temperature: TEMPERATURE,
    maxTokens: RESPONSE_BUDGET,
    finishReason,
    usage: completion.usage ?? null,
    durationMs: Date.now() - aiStart,
  };
  partialLog.rawResponse = raw;

  const parsed = tryParseJson(raw);
  if (parsed == null) {
    const reason = truncated
      ? `输出超出 ${RESPONSE_BUDGET} token 预算被截断且无法救援`
      : "AI 返回不是合法 JSON";
    return {
      ok: false,
      status: 500,
      error: `${reason}。文档约 ${docText.length} 字符。`,
      log: { ...partialLog, parseStrategy: "failed", error: reason },
    };
  }

  partialLog.parseStrategy = parsed.strategy;
  const result = parsed.value;

  // skill 在文档无效时返回 {error: CODE, message: "..."}
  if (
    result &&
    typeof result === "object" &&
    typeof (result as { error?: unknown }).error === "string"
  ) {
    const r = result as { error: string; message?: string };
    const friendly =
      r.message ??
      (r.error === "NO_DOCUMENT"
        ? "文档内容为空"
        : r.error === "UNRECOGNIZED_FORMAT"
        ? "无法识别为需求确认单结构"
        : `AI 返回错误：${r.error}`);
    return {
      ok: false,
      status: 400,
      error: friendly,
      log: { ...partialLog, result, error: `skill error code: ${r.error}` },
    };
  }

  return { ok: true, result, log: { ...partialLog, result }, truncated };
}

/* ---------- 合成"虚拟文档文本"用于复评 ---------- */

import type { Extraction, Requirement } from "@/lib/types";

export function synthesizeDocText(
  extraction: Pick<Extraction, "project_name" | "delivery_date" | "client_contact">,
  requirements: Requirement[]
): string {
  const lines: string[] = [];
  lines.push(`项目名称：${extraction.project_name || "（未填）"}`);
  if (extraction.delivery_date) lines.push(`交付日期：${extraction.delivery_date}`);
  const cc = extraction.client_contact;
  if (cc?.name || cc?.contact_info) {
    lines.push(`甲方负责人：${cc?.name ?? ""}　联系方式：${cc?.contact_info ?? ""}`);
  }
  lines.push("");
  lines.push("【需求清单】");
  lines.push("");
  for (const r of requirements) {
    const platforms = Array.isArray(r.platforms) && r.platforms.length ? `  涉及端：${r.platforms.join("、")}` : "";
    lines.push(`${String(r.seq).padStart(2, "0")}. ${r.name}${platforms}`);
    if (r.description) lines.push(`  功能描述：${r.description}`);
    if (r.reason) lines.push(`  新增原因：${r.reason}`);
    lines.push("");
  }
  return lines.join("\n");
}
