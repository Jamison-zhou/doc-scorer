import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { extractText } from "@/lib/parseDoc";
import { getSystemPrompt, buildUserMessage } from "@/lib/scorePrompt";
import { makeRunId, hashPrompt, writeRunLog, type RunLog } from "@/lib/runLog";
import { sanitizeProposals } from "@/lib/sanitize";
import { validateIssues, rescoreAfterValidation, gradeFromScore } from "@/lib/validateIssue";
import type { Issue, Requirement } from "@/lib/types";

const client = new OpenAI({
  apiKey: process.env.AI_API_KEY!,
  ...(process.env.AI_BASE_URL ? { baseURL: process.env.AI_BASE_URL } : {}),
});

const DEFAULT_MODEL = "moonshot-v1-128k";

/** 从模型名解析 context 上限。命中 "-8k"/"-32k"/"-128k" 即返回对应数值。 */
function modelContextWindow(model: string): number {
  const m = model.match(/-(\d+)k/i);
  return m ? Number(m[1]) * 1000 : 8000;
}

/** 截取文档文本，保留头尾，中间用省略标记替换。 */
function clipDoc(text: string, charBudget: number): string {
  if (text.length <= charBudget) return text;
  const head = Math.floor(charBudget * 0.7);
  const tail = charBudget - head - 80;
  return `${text.slice(0, head)}\n\n[... 文档过长，已截取头尾，省略中间约 ${text.length - head - tail} 字符 ...]\n\n${text.slice(-tail)}`;
}

/** 把可能被截断的 JSON 平衡到一个语法可解析的最近位置 */
function tryParse(s: string): { value: unknown; strategy: "direct" | "salvaged" } | null {
  try { return { value: JSON.parse(s), strategy: "direct" }; } catch { /* fall through */ }
  const m = s.match(/\{[\s\S]*\}/);
  const candidate = m ? m[0] : s;
  for (let cut = candidate.length; cut > 50; cut -= Math.max(1, Math.floor(cut / 200))) {
    const head = candidate.slice(0, cut);
    const trimmed = head.replace(/[,\s]+$/, "");
    let opens = 0, closes = 0, sqOpens = 0, sqCloses = 0, inStr = false, esc = false;
    for (const ch of trimmed) {
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === "{") opens++;
      else if (ch === "}") closes++;
      else if (ch === "[") sqOpens++;
      else if (ch === "]") sqCloses++;
    }
    if (inStr) continue;
    const closing = "]".repeat(Math.max(0, sqOpens - sqCloses)) + "}".repeat(Math.max(0, opens - closes));
    try { return { value: JSON.parse(trimmed + closing), strategy: "salvaged" }; } catch { /* keep cutting */ }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const runId = makeRunId();
  const startedAt = Date.now();
  const log: Partial<RunLog> = {
    id: runId,
    timestamp: new Date(startedAt).toISOString(),
  };

  // helper：失败时也要落日志
  const finalize = (
    res: NextResponse,
    fields: Partial<RunLog>
  ): NextResponse => {
    const merged: RunLog = {
      id: runId,
      timestamp: log.timestamp ?? new Date(startedAt).toISOString(),
      durationMs: Date.now() - startedAt,
      file: { name: "", size: 0, mime: "" },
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
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return finalize(
        NextResponse.json({ error: "请上传文件", runId }, { status: 400 }),
        { error: "no file in formData" }
      );
    }

    log.file = { name: file.name, size: file.size, mime: file.type ?? "" };

    if (file.size > 20 * 1024 * 1024) {
      return finalize(
        NextResponse.json({ error: "文件大小不能超过 20MB", runId }, { status: 400 }),
        { error: "file too large" }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const docText = await extractText(buffer, file.name);

    if (!docText.trim()) {
      return finalize(
        NextResponse.json({ error: "文档内容为空，请检查文件是否有内容", runId }, { status: 400 }),
        { doc: { length: 0, clipped: false, clippedLength: 0 }, error: "empty doc text" }
      );
    }

    const model = process.env.AI_MODEL ?? DEFAULT_MODEL;
    const ctx = modelContextWindow(model);
    const RESPONSE_BUDGET = 8000;
    const PROMPT_OVERHEAD = 3000;       // 新 SKILL.md 加了清单更长
    const TEMPERATURE = 0;              // 0 = greedy 解码，最大确定性
    const SEED = 42;                    // OpenAI 兼容的 seed 字段（Moonshot 支持的话会更稳）
    const inputTokenBudget = Math.max(2000, ctx - RESPONSE_BUDGET - PROMPT_OVERHEAD);
    const charBudget = inputTokenBudget * 2;
    const clipped = clipDoc(docText, charBudget);

    log.doc = {
      length: docText.length,
      clipped: clipped.length < docText.length,
      clippedLength: clipped.length,
    };

    let systemPrompt: string;
    try {
      systemPrompt = getSystemPrompt();
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      return finalize(
        NextResponse.json(
          { error: `读取 skill 失败：${m}。检查 .skills/presales-full-review/SKILL.md 是否存在。`, runId },
          { status: 500 }
        ),
        { error: `getSystemPrompt failed: ${m}` }
      );
    }

    const userMessage = buildUserMessage(clipped);
    log.prompts = {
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
        ? `输出超出 ${RESPONSE_BUDGET} token 预算被截断且无法救援`
        : "AI 返回不是合法 JSON";
      return finalize(
        NextResponse.json(
          {
            error: `${reason}。文档约 ${docText.length} 字符，模型 ${model} 上下文 ${ctx} token。建议：① 缩短文档；② 在 SKILL.md 给 issues 加更严格上限；③ 升级到 max_tokens 更大的模型。`,
            runId,
          },
          { status: 500 }
        ),
        { parseStrategy: "failed", error: reason }
      );
    }

    log.parseStrategy = parsed.strategy;
    const result = parsed.value;

    // 契约校验 1：proposals[].seq 必须 ⊆ extraction.requirements[].seq
    const ext = (result as { extraction?: { requirements?: Requirement[] } } | null)?.extraction;
    if (ext?.requirements) {
      const validSeqs = new Set<number>(ext.requirements.map((r) => r.seq));
      const { clean, dropped } = sanitizeProposals(
        (result as { proposals?: unknown }).proposals,
        validSeqs,
      );
      (result as { proposals: unknown }).proposals = clean;
      if (dropped.length > 0) {
        console.warn(`[score] 剔除 ${dropped.length} 条非法 proposal:`, dropped);
      }
    }

    // 契约校验 2：issues 后置校验——剔除违反闭集模糊词 / 漏看原文已写边界 等违规 issue
    const scoring = (result as { scoring?: { issues?: Issue[]; total_score?: number; dimensions?: { comment: string }[]; verdict?: string; grade?: string; grade_label?: string } } | null)?.scoring;
    if (ext?.requirements && scoring?.issues) {
      const { kept, dropped } = validateIssues(scoring.issues, ext.requirements);
      scoring.issues = kept;
      if (dropped.length > 0) {
        console.warn(`[score] 后置校验剔除 ${dropped.length} 条违规 issue:`,
          dropped.map((d) => `[${d.issue.checklist_item}] ${d.reason}`));
        // 回补分数 + 重算 grade
        const oldScore = scoring.total_score ?? 0;
        const newScore = rescoreAfterValidation(oldScore, dropped);
        scoring.total_score = newScore;
        const { grade, grade_label } = gradeFromScore(newScore);
        scoring.grade = grade;
        scoring.grade_label = grade_label;
        // verdict 末尾追加校验摘要
        scoring.verdict = (scoring.verdict ?? "") + ` [代码校验：剔除 ${dropped.length} 条违规扣分，分数 ${oldScore} → ${newScore}]`;
      }
    }

    // 新 skill 在文档无效时返回 {error: CODE, message: "..."}，按用户错误处理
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
      return finalize(
        NextResponse.json({ error: friendly, runId }, { status: 400 }),
        { result, error: `skill error code: ${r.error}` }
      );
    }

    return finalize(
      NextResponse.json({
        result,
        runId,
        meta: {
          docLength: docText.length,
          clipped: clipped.length < docText.length,
          truncated,
          model,
          runId,
        },
      }),
      { result }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "服务器错误，请稍后重试";
    return finalize(
      NextResponse.json({ error: message, runId }, { status: 500 }),
      { error: message }
    );
  }
}
