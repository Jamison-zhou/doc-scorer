import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { extractText } from "@/lib/platform/docParser";
import { getSystemPrompt, buildUserMessage } from "@/lib/scorePrompt";
import { makeRunId, hashPrompt, writeRunLog, type RunLog } from "@/lib/runLog";
import { sanitizeProposals } from "@/lib/sanitize";
import { validateIssues } from "@/lib/validateIssue";
import {
  validateAuditCompleteness,
  scoreFromAudit,
  synthesizeVerdict,
  syncAuditAfterIssueDrop,
  reconcileAuditAndIssues,
  padMissingAuditRowsAsFail,
} from "@/lib/auditTable";
import type { AuditEntry, Issue, Requirement, Scoring } from "@/lib/types";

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

    // 契约校验 2：audit-driven scoring（spec §7.1）
    // AI 输出现在不含 scoring；issues / audit_table / verdict_qualitative 在顶层
    const aiIssues = (result as { issues?: Issue[] } | null)?.issues ?? [];
    const aiAudit = ((result as { audit_table?: AuditEntry[] } | null)?.audit_table) ?? [];
    const aiVerdictQualitative = (result as { verdict_qualitative?: string } | null)?.verdict_qualitative ?? "";

    const reqCount = ext?.requirements?.length ?? 0;
    const completeness = validateAuditCompleteness(aiAudit, reqCount);
    const auditIncomplete = !completeness.ok;

    if (auditIncomplete) {
      console.warn(
        `[score] audit_table 不完整 (missing=${completeness.missing.length}, extra=${completeness.extra.length}, invalid=${completeness.invalid.length})，走降级路径`
      );
    }

    // 步骤 B: validateIssue 校验 + 同步 audit
    const requirements: Requirement[] = ext?.requirements ?? [];
    const { kept: keptIssues, dropped: droppedIssues } = validateIssues(aiIssues, requirements);
    let workingAudit = aiAudit;
    if (droppedIssues.length > 0 && !auditIncomplete) {
      workingAudit = syncAuditAfterIssueDrop(workingAudit, droppedIssues.map(d => d.issue));
    }

    // 步骤 C: pad missing rows + 算分
    let scoringAudit = workingAudit;
    if (auditIncomplete) {
      scoringAudit = padMissingAuditRowsAsFail(workingAudit, reqCount, completeness.missing);
    }
    const computed = scoreFromAudit(scoringAudit, reqCount);

    // 步骤 D: 对账（仅完整时）
    if (!auditIncomplete) {
      const reconcile = reconcileAuditAndIssues(workingAudit, keptIssues);
      if (!reconcile.ok) {
        console.warn(`[score] audit/issues 对账警告:`, reconcile.warnings);
      }
    }

    // 步骤 E: 合成最终 scoring
    let finalVerdict = synthesizeVerdict(computed, aiVerdictQualitative);
    if (auditIncomplete) {
      finalVerdict += ` [⚠ AI 输出 audit 不完整：${completeness.missing.length} 项按 fail 计入]`;
    }
    if (droppedIssues.length > 0) {
      console.warn(
        `[score] 后置校验剔除 ${droppedIssues.length} 条违规 issue:`,
        droppedIssues.map((d) => `[${d.issue.checklist_item}] ${d.reason}`)
      );
      finalVerdict += ` [代码校验：剔除 ${droppedIssues.length} 条违规 issue]`;
    }

    const finalScoring: Scoring = {
      total_score: computed.total_score,
      grade: computed.grade,
      grade_label: computed.grade_label,
      dimensions: computed.dimensions.map(d => ({
        name: d.name, score: d.score, max: d.max, comment: d.comment,
      })),
      verdict: finalVerdict,
      issues: keptIssues,
    };

    // 注入回 result（前端形状不变）
    (result as { scoring: Scoring }).scoring = finalScoring;
    (result as { audit_table: AuditEntry[] }).audit_table = workingAudit;
    // 注入 meta 到 result 让 listRunLogs 能读到 audit_incomplete
    // （注：result.meta 与 FullResult.meta 字段共用 — 当前只有 audit_incomplete 在用，未来若加更多需合并）
    (result as { meta?: { audit_incomplete?: boolean } }).meta = { audit_incomplete: auditIncomplete };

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
          audit_incomplete: auditIncomplete,
          audit_row_count: workingAudit.length,
          audit_fail_count: workingAudit.filter(r => r.verdict === "fail").length,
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
