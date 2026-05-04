/**
 * POST /api/admin/dictionaries/[detectorId]/translate
 *
 * D1 lane:把 admin 的自然语言指令翻译成字典 JSON patch。
 *
 * 第一波支持 (P5 phase):
 *   - D4_vague_word        — flat list:{ words: string[] }
 *   - D10_empty_reason     — flat list:{ blacklist_phrases: string[] } (thresholds 不动)
 *   - D5_boundary_handling — categorized:6 类 keywords lists,patch 含 category 字段
 *
 * 待 P6 扩展:
 *   - D2_term_drift  — 同义对 (a, b, mode) 三元结构
 *   - D6_device_spec — 工程规格,LLM 要懂工程语义
 *   - D7_platform_consistency — 端别名映射
 *
 * 流程统一:
 *   1. requireAdmin + zod body 校验
 *   2. detector handler.preparePrompt(current, instruction) → { system, user }
 *   3. createLLMFromActiveConfig().call() → text
 *   4. handler.parsePatch(text, current) → { patch, preview, error? }
 *   5. 返回 { ok, patch, preview, llm_raw } 或 { ok:false, error, llm_raw? }
 *
 * preview 始终是 raw content "after" snapshot,admin 走 PUT 走标准字典 API
 * (history 自动归档)。本路由不写 db。
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { createLLMFromActiveConfig } from "@/lib/platform/llm";
import {
  DEFAULT_D4_DICT,
  DEFAULT_D5_DICT,
  DEFAULT_D10_DICT,
} from "@/lib/domain/detectors/defaults";

const bodySchema = z.object({
  instruction: z.string().min(2, "指令至少 2 个字").max(500, "指令过长"),
});

interface TranslateOk {
  ok: true;
  patch: { added: string[]; removed: string[]; category?: string };
  preview: { before: string[]; after: string[]; category?: string; nextContent: unknown };
  llm_raw: string;
}
interface TranslateErr {
  ok: false;
  error: string;
  llm_raw?: string;
}
type TranslateResult = TranslateOk | TranslateErr;

interface DetectorHandler {
  /** 拉当前字典内容 (db or fallback) — 返回 raw content object */
  fetchCurrent: () => Promise<unknown>;
  /** 用 LLM 翻译指令为 patch,返回归一化结构 */
  translate: (current: unknown, instruction: string) => Promise<TranslateResult>;
}

/* ============================================================
 * Handler: flat string list (D4 / D10 共用模板)
 * ============================================================ */
function makeFlatListHandler({
  detectorId,
  detectorLabel,
  field,
  fallback,
}: {
  detectorId: string;
  detectorLabel: string;
  field: string;
  fallback: Record<string, unknown>;
}): DetectorHandler {
  return {
    async fetchCurrent() {
      const dbDict = await db.dictionary.findFirst({ where: { detector_id: detectorId } });
      return (dbDict?.content as Record<string, unknown> | null) ?? fallback;
    },
    async translate(current, instruction) {
      const list = Array.isArray((current as Record<string, unknown>)[field])
        ? ((current as Record<string, unknown>)[field] as string[])
        : [];
      const llm = await createLLMFromActiveConfig();
      let result;
      try {
        result = await llm.call({
          system: `你是 doc-scorer 的字典编辑助手。你管理的是「${detectorLabel}」字典 — 一个中文短语字符串列表,命中后会建议作者改写。

任务:把用户的中文指令翻译成对当前字典的 JSON patch。

# 严格规则
1. 输出**只能**是合法 JSON,**没有 markdown 代码块**,**没有解释**
2. JSON 形态:{"added": ["词1", "词2"], "removed": ["词3"]}
3. 不要发明用户没明说的词;用户没说的不要加
4. 词条只能是 1-20 字的中文/数字/英文混合短语
5. 如果用户的请求超出字典能表达的范围,输出 {"added": [], "removed": [], "_warning": "<具体原因>"}
6. added 与 removed 不能同时含同一个词

# 当前字典 (${list.length} 个词)
${JSON.stringify(list)}`,
          user: instruction,
          maxTokens: 800,
          temperature: 0,
        });
      } catch (e) {
        return { ok: false, error: `LLM 调用失败:${e instanceof Error ? e.message : "unknown"}` };
      }

      const parsed = parseFlatPatch(result.text);
      if (!parsed.ok) return { ...parsed, llm_raw: result.text.slice(0, 400) };

      const before = [...list];
      const removeSet = new Set(parsed.removed);
      const afterSet = new Set(before.filter((w) => !removeSet.has(w)));
      parsed.added.forEach((w) => afterSet.add(w));
      const after = Array.from(afterSet);

      const effectiveAdded = parsed.added.filter((w) => !before.includes(w));
      const effectiveRemoved = parsed.removed.filter((w) => before.includes(w));

      const nextContent = { ...(current as Record<string, unknown>), [field]: after };

      return {
        ok: true,
        patch: { added: effectiveAdded, removed: effectiveRemoved },
        preview: { before, after, nextContent },
        llm_raw: result.text.slice(0, 400),
      };
    },
  };
}

/* ============================================================
 * Handler: categorized lists (D5 multi-category keywords)
 * ============================================================ */
function makeD5Handler(): DetectorHandler {
  const detectorId = "D5_boundary_handling";
  const CATEGORIES = [
    "empty_data_keywords",
    "failure_keywords",
    "concurrency_keywords",
    "read_verbs",
    "write_verbs",
    "multiuser_indicators",
  ] as const;
  return {
    async fetchCurrent() {
      const dbDict = await db.dictionary.findFirst({ where: { detector_id: detectorId } });
      return (dbDict?.content as Record<string, unknown> | null) ?? DEFAULT_D5_DICT;
    },
    async translate(current, instruction) {
      const cur = current as Record<string, string[]>;
      const summary = CATEGORIES.map((c) => `  - ${c} (${(cur[c] ?? []).length}): ${JSON.stringify((cur[c] ?? []).slice(0, 8))}${(cur[c] ?? []).length > 8 ? " …" : ""}`).join("\n");

      const llm = await createLLMFromActiveConfig();
      let result;
      try {
        result = await llm.call({
          system: `你是 doc-scorer 的字典编辑助手。你管理的是「D5 边界处理白名单」字典 — 含 6 类关键词列表,detector 用它检测需求文档是否覆盖了边界场景。

# 6 类
- empty_data_keywords:数据为空 / 占位提示相关 (如"为空","无数据")
- failure_keywords:失败 / 异常处理相关 (如"失败","异常","超时")
- concurrency_keywords:并发 / 重复提交相关 (如"并发","幂等","锁")
- read_verbs:读操作动词 (如"查询","显示")
- write_verbs:写操作动词 (如"保存","提交","删除")
- multiuser_indicators:多用户场景标识 (如"并发","审批流")

# 任务
把用户的中文指令翻译成对**指定类别**的字典 patch。

# 严格规则
1. 输出**只能**是合法 JSON,**没有 markdown 代码块**,**没有解释**
2. JSON 形态:{"category": "<6类之一>", "added": ["词1"], "removed": ["词2"]}
3. category 必须是 6 类之一精确字符串;无法判断时返回
   {"category": "", "added": [], "removed": [], "_warning": "<原因,如:无法判断词条属于哪一类>"}
4. 不要发明用户没明说的词
5. 一次只改一个类别 (用户指令里有提示就用;没提示就让 LLM 推断)

# 当前字典
${summary}`,
          user: instruction,
          maxTokens: 800,
          temperature: 0,
        });
      } catch (e) {
        return { ok: false, error: `LLM 调用失败:${e instanceof Error ? e.message : "unknown"}` };
      }

      const parsed = parseCategorizedPatch(result.text, CATEGORIES as unknown as readonly string[]);
      if (!parsed.ok) return { ...parsed, llm_raw: result.text.slice(0, 400) };

      const list = (cur[parsed.category] as string[] | undefined) ?? [];
      const before = [...list];
      const removeSet = new Set(parsed.removed);
      const afterSet = new Set(before.filter((w) => !removeSet.has(w)));
      parsed.added.forEach((w) => afterSet.add(w));
      const after = Array.from(afterSet);

      const effectiveAdded = parsed.added.filter((w) => !before.includes(w));
      const effectiveRemoved = parsed.removed.filter((w) => before.includes(w));

      const nextContent = { ...cur, [parsed.category]: after };

      return {
        ok: true,
        patch: { added: effectiveAdded, removed: effectiveRemoved, category: parsed.category },
        preview: { before, after, category: parsed.category, nextContent },
        llm_raw: result.text.slice(0, 400),
      };
    },
  };
}

/* ============================================================
 * Handler registry
 * ============================================================ */
const HANDLERS: Record<string, DetectorHandler> = {
  D4_vague_word: makeFlatListHandler({
    detectorId: "D4_vague_word",
    detectorLabel: "D4 模糊措辞黑名单",
    field: "words",
    fallback: DEFAULT_D4_DICT as unknown as Record<string, unknown>,
  }),
  D10_empty_reason: makeFlatListHandler({
    detectorId: "D10_empty_reason",
    detectorLabel: "D10 空 reason 兜底",
    field: "blacklist_phrases",
    fallback: DEFAULT_D10_DICT as unknown as Record<string, unknown>,
  }),
  D5_boundary_handling: makeD5Handler(),
};

/* ============================================================
 * route
 * ============================================================ */
type RouteCtx = { params: Promise<{ detectorId: string }> };

export async function POST(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { detectorId } = await ctx.params;

  const handler = HANDLERS[detectorId];
  if (!handler) {
    return NextResponse.json(
      {
        ok: false,
        error: `当前版本支持 ${Object.keys(HANDLERS).join(" / ")},${detectorId} 暂未支持自然语言规则`,
      },
      { status: 405 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "body 不是 JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "校验失败" },
      { status: 400 },
    );
  }

  const current = await handler.fetchCurrent();
  const result = await handler.translate(current, parsed.data.instruction);
  return NextResponse.json(result, { status: result.ok ? 200 : 422 });
}

/* ============================================================
 * Patch parsers
 * ============================================================ */
const flatPatchSchema = z.object({
  added: z.array(z.string().min(1).max(40)).max(50),
  removed: z.array(z.string().min(1).max(40)).max(50),
});

function cleanLlmJson(raw: string): string {
  return raw.trim().replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
}

function parseFlatPatch(raw: string): { ok: true; added: string[]; removed: string[] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleanLlmJson(raw));
  } catch {
    return { ok: false, error: "LLM 输出不是合法 JSON,请重试或换一种表述" };
  }
  if (parsed && typeof parsed === "object" && "_warning" in parsed) {
    const w = (parsed as { _warning?: unknown })._warning;
    return { ok: false, error: typeof w === "string" ? w : "请求超出字典能力范围" };
  }
  const r = flatPatchSchema.safeParse(parsed);
  if (!r.success) return { ok: false, error: `LLM 输出形态不对:${r.error.issues[0]?.message ?? "schema 不匹配"}` };
  return { ok: true, added: r.data.added, removed: r.data.removed };
}

function parseCategorizedPatch(
  raw: string,
  validCategories: readonly string[],
): { ok: true; category: string; added: string[]; removed: string[] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleanLlmJson(raw));
  } catch {
    return { ok: false, error: "LLM 输出不是合法 JSON,请重试或换一种表述" };
  }
  if (parsed && typeof parsed === "object" && "_warning" in parsed) {
    const w = (parsed as { _warning?: unknown })._warning;
    return { ok: false, error: typeof w === "string" ? w : "请求超出字典能力范围" };
  }
  const schema = z.object({
    category: z.string(),
    added: z.array(z.string().min(1).max(40)).max(50),
    removed: z.array(z.string().min(1).max(40)).max(50),
  });
  const r = schema.safeParse(parsed);
  if (!r.success) return { ok: false, error: `LLM 输出形态不对:${r.error.issues[0]?.message ?? "schema 不匹配"}` };
  if (!validCategories.includes(r.data.category)) {
    return { ok: false, error: `LLM 输出的 category="${r.data.category}" 不是合法类别 (合法:${validCategories.join("|")})` };
  }
  return { ok: true, category: r.data.category, added: r.data.added, removed: r.data.removed };
}
