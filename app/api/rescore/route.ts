import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { getSystemPrompt, buildUserMessage } from "@/lib/scorePrompt";
import { synthesizeDocText } from "@/lib/synthesizeDoc";
import { makeRunId, hashPrompt, writeRunLog, type RunLog } from "@/lib/runLog";
import { validateIssues } from "@/lib/validateIssue";
import {
  validateAuditCompleteness,
  scoreFromAudit,
  synthesizeVerdict,
  syncAuditAfterIssueDrop,
  reconcileAuditAndIssues,
  padMissingAuditRowsAsFail,
} from "@/lib/auditTable";
import type { AuditEntry, Extraction, Issue, Requirement, Scoring } from "@/lib/types";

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

    // audit-driven scoring（spec §7.1 + §7.2 rescore 特殊处理）
    // AI 输出现在不含 scoring；issues / audit_table / verdict_qualitative 在顶层
    const aiIssues = (result as { issues?: Issue[] } | null)?.issues ?? [];
    const aiAudit = ((result as { audit_table?: AuditEntry[] } | null)?.audit_table) ?? [];
    const aiVerdictQualitative = (result as { verdict_qualitative?: string } | null)?.verdict_qualitative ?? "";

    // rescore: reqCount 用用户传入的 requirements（权威 N），不是 AI 重抽的（spec §7.2）
    const reqCount = requirements.length;
    const completeness = validateAuditCompleteness(aiAudit, reqCount);
    const auditIncomplete = !completeness.ok;

    if (auditIncomplete) {
      console.warn(
        `[rescore] audit_table 不完整 (missing=${completeness.missing.length}, extra=${completeness.extra.length}, invalid=${completeness.invalid.length})，走降级路径`
      );
    }

    const { kept: keptIssues, dropped: droppedIssues } = validateIssues(aiIssues, requirements);
    let workingAudit = aiAudit;
    if (droppedIssues.length > 0 && !auditIncomplete) {
      workingAudit = syncAuditAfterIssueDrop(workingAudit, droppedIssues.map(d => d.issue));
    }

    let scoringAudit = workingAudit;
    if (auditIncomplete) {
      scoringAudit = padMissingAuditRowsAsFail(workingAudit, reqCount, completeness.missing);
    }
    const computed = scoreFromAudit(scoringAudit, reqCount);

    if (!auditIncomplete) {
      const reconcile = reconcileAuditAndIssues(workingAudit, keptIssues);
      if (!reconcile.ok) {
        console.warn(`[rescore] audit/issues 对账警告:`, reconcile.warnings);
      }
    }

    let finalVerdict = synthesizeVerdict(computed, aiVerdictQualitative);
    if (auditIncomplete) {
      finalVerdict += ` [⚠ AI 输出 audit 不完整：${completeness.missing.length} 项按 fail 计入]`;
    }
    if (droppedIssues.length > 0) {
      console.warn(
        `[rescore] 后置校验剔除 ${droppedIssues.length} 条违规 issue:`,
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

    (result as { scoring: Scoring }).scoring = finalScoring;
    (result as { audit_table: AuditEntry[] }).audit_table = workingAudit;
    (result as { meta?: { audit_incomplete?: boolean } }).meta = { audit_incomplete: auditIncomplete };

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
          audit_incomplete: auditIncomplete,
          audit_row_count: workingAudit.length,
          audit_fail_count: workingAudit.filter(r => r.verdict === "fail").length,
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
