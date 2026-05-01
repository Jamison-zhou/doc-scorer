import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { getSystemPrompt, buildUserMessage } from "@/lib/scorePrompt";
import { synthesizeDocText } from "@/lib/synthesizeDoc";
import { makeRunId, hashPrompt, writeRunLog, type RunLog } from "@/lib/runLog";
import { validateIssues, rescoreAfterValidation, gradeFromScore } from "@/lib/validateIssue";
import type { Extraction, Issue, Requirement } from "@/lib/types";

const client = new OpenAI({
  apiKey: process.env.AI_API_KEY!,
  ...(process.env.AI_BASE_URL ? { baseURL: process.env.AI_BASE_URL } : {}),
});

const DEFAULT_MODEL = "moonshot-v1-128k";

function modelContextWindow(model: string): number {
  const m = model.match(/-(\d+)k/i);
  return m ? Number(m[1]) * 1000 : 8000;
}

function tryParse(s: string): { value: unknown; strategy: "direct" | "salvaged" } | null {
  try { return { value: JSON.parse(s), strategy: "direct" }; } catch { /* */ }
  const m = s.match(/\{[\s\S]*\}/);
  const candidate = m ? m[0] : s;
  for (let cut = candidate.length; cut > 50; cut -= Math.max(1, Math.floor(cut / 200))) {
    const head = candidate.slice(0, cut).replace(/[,\s]+$/, "");
    let opens = 0, closes = 0, sqOpens = 0, sqCloses = 0, inStr = false, esc = false;
    for (const ch of head) {
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === "{") opens++; else if (ch === "}") closes++;
      else if (ch === "[") sqOpens++; else if (ch === "]") sqCloses++;
    }
    if (inStr) continue;
    const closing = "]".repeat(Math.max(0, sqOpens - sqCloses)) + "}".repeat(Math.max(0, opens - closes));
    try { return { value: JSON.parse(head + closing), strategy: "salvaged" }; } catch { /* keep cutting */ }
  }
  return null;
}

interface RescoreBody {
  extraction: Pick<Extraction, "project_name" | "delivery_date" | "client_contact">;
  requirements: Requirement[];
  origin_run_id?: string; // 关联到首次评分的日志，便于审计
  originalRequirements?: Requirement[]; // 首次评分时的原始 requirements，复评时带上让 AI 看到改写前后差异
}

export async function POST(req: NextRequest) {
  const runId = makeRunId();
  const startedAt = Date.now();
  const log: Partial<RunLog> = {
    id: runId,
    timestamp: new Date(startedAt).toISOString(),
  };

  const finalize = (res: NextResponse, fields: Partial<RunLog>): NextResponse => {
    const merged: RunLog = {
      id: runId,
      timestamp: log.timestamp ?? new Date(startedAt).toISOString(),
      durationMs: Date.now() - startedAt,
      file: { name: "[rescore-synthetic]", size: 0, mime: "" },
      doc: { length: 0, clipped: false, clippedLength: 0 },
      ai: { model: "", contextWindow: 0, temperature: 0, maxTokens: 0, finishReason: null, usage: null, durationMs: 0 },
      prompts: { systemHash: "", system: "", user: "" },
      rawResponse: "",
      parseStrategy: "failed",
      result: null,
      error: null,
      ...log,
      ...fields,
    };
    writeRunLog(merged);
    return res;
  };

  try {
    const body = (await req.json()) as RescoreBody;
    const { extraction, requirements, origin_run_id, originalRequirements } = body;

    if (!extraction || !Array.isArray(requirements)) {
      return finalize(
        NextResponse.json({ error: "请求体必须包含 extraction 和 requirements", runId }, { status: 400 }),
        { error: "missing extraction or requirements" }
      );
    }

    const docText = synthesizeDocText(
      extraction,
      requirements,
      Array.isArray(originalRequirements) ? originalRequirements : undefined
    );
    const fileName = `[rescore${origin_run_id ? `-from-${origin_run_id}` : ""}].synthetic.md`;
    log.file = { name: fileName, size: Buffer.byteLength(docText, "utf-8"), mime: "text/markdown" };
    log.doc = { length: docText.length, clipped: false, clippedLength: docText.length };

    const model = process.env.AI_MODEL ?? DEFAULT_MODEL;
    const ctx = modelContextWindow(model);
    const RESPONSE_BUDGET = 8000;
    const TEMPERATURE = 0;
    const SEED = 42;

    let systemPrompt: string;
    try { systemPrompt = getSystemPrompt(); }
    catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      return finalize(
        NextResponse.json({ error: `读取 skill 失败：${m}`, runId }, { status: 500 }),
        { error: `getSystemPrompt failed: ${m}` }
      );
    }

    const userMessage = buildUserMessage(docText);
    log.prompts = { systemHash: hashPrompt(systemPrompt), system: systemPrompt, user: userMessage };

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

    log.ai = {
      model,
      contextWindow: ctx,
      temperature: TEMPERATURE,
      maxTokens: RESPONSE_BUDGET,
      finishReason,
      usage: completion.usage ?? null,
      durationMs: Date.now() - aiStart,
    };
    log.rawResponse = raw;

    const parsed = tryParse(raw);
    if (parsed == null) {
      const reason = truncated
        ? `输出超出 ${RESPONSE_BUDGET} token 预算被截断`
        : "AI 返回不是合法 JSON";
      return finalize(
        NextResponse.json({ error: reason, runId }, { status: 500 }),
        { parseStrategy: "failed", error: reason }
      );
    }

    log.parseStrategy = parsed.strategy;
    const result = parsed.value;

    if (
      result &&
      typeof result === "object" &&
      typeof (result as { error?: unknown }).error === "string"
    ) {
      const r = result as { error: string; message?: string };
      return finalize(
        NextResponse.json({ error: r.message ?? `AI 返回错误：${r.error}`, runId }, { status: 400 }),
        { result, error: `skill error code: ${r.error}` }
      );
    }

    // 后置校验：剔除违规 issue + 回补分数
    // 注意：rescore 的 ext.requirements 是 AI 重新抽取的（基于 synthesizeDoc 合成文本），
    // 但用户传入的 requirements 才是"权威原文"，按它做关键词匹配更准确
    const scoring = (result as { scoring?: { issues?: Issue[]; total_score?: number; verdict?: string; grade?: string; grade_label?: string } } | null)?.scoring;
    if (scoring?.issues) {
      const { kept, dropped } = validateIssues(scoring.issues, requirements);
      scoring.issues = kept;
      if (dropped.length > 0) {
        console.warn(`[rescore] 后置校验剔除 ${dropped.length} 条违规 issue:`,
          dropped.map((d) => `[${d.issue.checklist_item}] ${d.reason}`));
        const oldScore = scoring.total_score ?? 0;
        const newScore = rescoreAfterValidation(oldScore, dropped);
        scoring.total_score = newScore;
        const { grade, grade_label } = gradeFromScore(newScore);
        scoring.grade = grade;
        scoring.grade_label = grade_label;
        scoring.verdict = (scoring.verdict ?? "") + ` [代码校验：剔除 ${dropped.length} 条违规扣分，分数 ${oldScore} → ${newScore}]`;
      }
    }

    return finalize(
      NextResponse.json({
        result,
        runId,
        meta: {
          docLength: docText.length,
          clipped: false,
          truncated,
          model,
          runId,
          isRescore: true,
          originRunId: origin_run_id ?? null,
        },
      }),
      { result }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "服务器错误";
    return finalize(
      NextResponse.json({ error: message, runId }, { status: 500 }),
      { error: message }
    );
  }
}
