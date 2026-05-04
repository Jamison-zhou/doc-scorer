/**
 * POST /api/admin/dictionaries/[detectorId]/translate
 *
 * D1 试点:把 admin 的自然语言指令翻译成字典 JSON patch。
 *   body:  { instruction: string }
 *   resp:  { ok: true,  patch: { added: string[], removed: string[] },
 *                       preview: { before: string[], after: string[] } } |
 *          { ok: false, error: string, llm_raw?: string }
 *
 * 第一版:仅 D4_vague_word(`{ words: string[] }` schema 最简单)。
 * 其他 detector 返回 405 NOT_SUPPORTED。
 *
 * 实现:
 *   1. 校验 detector 在白名单 (当前只 D4)
 *   2. 拉当前字典 (db Dictionary 或 fallback DEFAULT_D4_DICT)
 *   3. createLLMFromActiveConfig() → 调 LLM 翻译
 *      system prompt 教 LLM 输出 {added, removed}
 *   4. 校验 LLM 输出是合法 JSON + 形态正确
 *   5. 计算 preview (current minus removed plus added,去重)
 *   6. 返回给 admin review,不直接 write — admin 必须再走 PUT 才落库
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { createLLMFromActiveConfig } from "@/lib/platform/llm";
import { DEFAULT_D4_DICT } from "@/lib/domain/detectors/defaults";

const SUPPORTED = new Set(["D4_vague_word"]);

const bodySchema = z.object({
  instruction: z.string().min(2, "指令至少 2 个字").max(500, "指令过长"),
});

const patchSchema = z.object({
  added: z.array(z.string().min(1).max(40)).max(50, "一次最多 50 个新增"),
  removed: z.array(z.string().min(1).max(40)).max(50, "一次最多 50 个删除"),
});

type RouteCtx = { params: Promise<{ detectorId: string }> };

export async function POST(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { detectorId } = await ctx.params;

  if (!SUPPORTED.has(detectorId)) {
    return NextResponse.json(
      { ok: false, error: `当前版本仅 D4_vague_word 支持自然语言规则,${detectorId} 待后续扩展` },
      { status: 405 },
    );
  }

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ ok: false, error: "body 不是 JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "校验失败" },
      { status: 400 },
    );
  }
  const { instruction } = parsed.data;

  // 拉当前字典(db 或 fallback hardcoded)
  const dbDict = await db.dictionary.findFirst({ where: { detector_id: detectorId } });
  const currentContent = (dbDict?.content as { words?: string[] } | null) ?? DEFAULT_D4_DICT;
  const currentWords = Array.isArray(currentContent.words) ? currentContent.words : [];

  // LLM 翻译
  let llmText = "";
  try {
    const llm = await createLLMFromActiveConfig();
    const result = await llm.call({
      system: `你是 doc-scorer 的字典编辑助手。你管理的是「D4 模糊措辞黑名单」字典 — 一个中文词条字符串列表,命中后会建议作者用更可量化的指标替代。

任务:把用户的中文指令翻译成对当前字典的 JSON patch。

# 严格规则
1. 输出**只能**是合法 JSON,**没有 markdown 代码块**,**没有解释**
2. JSON 形态:{"added": ["词1", "词2"], "removed": ["词3"]}
3. 不要发明用户没明说的词;用户没说的不要加
4. 词条只能是 1-20 字的中文/数字/英文混合短语
5. 如果用户的请求超出字典能表达的范围(比如想加正则、规则、长句子),输出
   {"added": [], "removed": [], "_warning": "<具体原因>"}
6. added 与 removed 不能同时含同一个词

# 当前字典(${currentWords.length} 个词)
${JSON.stringify(currentWords)}`,
      user: instruction,
      maxTokens: 800,
      temperature: 0,
    });
    llmText = result.text;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: `LLM 调用失败:${e instanceof Error ? e.message : "unknown"}` },
      { status: 500 },
    );
  }

  // 解析 LLM 输出
  let patchRaw: unknown;
  try {
    // 容忍 LLM 输出有 ```json 包裹
    const cleaned = llmText.trim().replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
    patchRaw = JSON.parse(cleaned);
  } catch {
    return NextResponse.json(
      { ok: false, error: "LLM 输出不是合法 JSON,请重试或换一种表述", llm_raw: llmText.slice(0, 400) },
      { status: 422 },
    );
  }

  // 处理 _warning 半成功
  if (patchRaw && typeof patchRaw === "object" && "_warning" in patchRaw) {
    const w = (patchRaw as { _warning?: unknown })._warning;
    return NextResponse.json(
      { ok: false, error: typeof w === "string" ? w : "请求超出 D4 字典能力范围" },
      { status: 422 },
    );
  }

  const patchParsed = patchSchema.safeParse(patchRaw);
  if (!patchParsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: `LLM 输出形态不对:${patchParsed.error.issues[0]?.message ?? "schema 不匹配"}`,
        llm_raw: llmText.slice(0, 400),
      },
      { status: 422 },
    );
  }
  const { added, removed } = patchParsed.data;

  // 去重 + 应用
  const before = [...currentWords];
  const removeSet = new Set(removed);
  const afterSet = new Set(before.filter((w) => !removeSet.has(w)));
  added.forEach((w) => afterSet.add(w));
  const after = Array.from(afterSet);

  // 真实生效的 added/removed (去掉重复 + 已不在的)
  const effectiveAdded = added.filter((w) => !before.includes(w));
  const effectiveRemoved = removed.filter((w) => before.includes(w));

  return NextResponse.json({
    ok: true,
    patch: { added: effectiveAdded, removed: effectiveRemoved },
    preview: { before, after },
    llm_raw: llmText.slice(0, 400),
  });
}
