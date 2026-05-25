/**
 * POST /api/admin/llm/[id]/test —— 测试连接
 *
 * 解密 api_key,直接 fetch 该 provider 的 /chat/completions 发个简单 prompt,
 * 看 200 OK + 返回耗时。不写库,不计入 LLMCallTrace。
 *
 * 返回:
 *   { ok: true, latency_ms, sample: "你好" } 或
 *   { ok: false, error: <reason> }
 */

import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/platform/permissions";
import { db } from "@/lib/platform/db";
import { decryptApiKey } from "@/lib/platform/llm";
import { getConfig } from "@/lib/platform/config";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:llm_test");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const c = await db.lLMConfig.findUnique({ where: { id } });
  if (!c) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  let cfg: ReturnType<typeof getConfig>;
  try { cfg = getConfig(); } catch (e) {
    console.error("[/api/admin/llm/[id]/test] getConfig failed:", e);
    return NextResponse.json({ ok: false, error: "加密密钥未配置，请联系管理员" });
  }

  let apiKey: string;
  try {
    apiKey = decryptApiKey(c.api_key_encrypted, cfg.llmEncryption.key);
  } catch (e) {
    console.error("[/api/admin/llm/[id]/test] decrypt failed:", e);
    return NextResponse.json({ ok: false, error: "API 密钥解密失败，请检查加密配置" });
  }

  const baseUrl = c.base_url ?? (c.provider === "xiaomi"
    ? "https://api.xiaomimimo.com/v1"
    : "https://api.moonshot.cn/v1");

  const t0 = Date.now();
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: c.model,
        messages: [{ role: "user", content: "回复一个字:好" }],
        // max_tokens 给足 — reasoning 模型 (Kimi K2.6 / o1 系列等) 会先吐 reasoning_content
        // 再吐正式 content, 太小会全用在 thinking 上导致 content 为空假阳性失败.
        max_tokens: 512,
        // temperature 跟随 config — 部分模型 (Kimi K2.6) 硬性要求 temperature=1, 测试用同款.
        temperature: c.temperature,
      }),
      signal: AbortSignal.timeout(Math.min(c.timeout_ms, 30_000)),
    });
    const latency_ms = Date.now() - t0;
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[/api/admin/llm/[id]/test] upstream HTTP error:", res.status, text.slice(0, 500));
      return NextResponse.json({
        ok: false,
        error: `上游服务返回 HTTP ${res.status}，请检查 base_url / model / api_key`,
        latency_ms,
      });
    }
    const json = (await res.json().catch(() => null)) as { choices?: Array<{ message?: { content?: string } }> } | null;
    const sample = json?.choices?.[0]?.message?.content ?? "(无 content)";
    return NextResponse.json({ ok: true, latency_ms, sample: sample.slice(0, 50) });
  } catch (e) {
    const latency_ms = Date.now() - t0;
    console.error("[/api/admin/llm/[id]/test] fetch failed:", e);
    return NextResponse.json({
      ok: false,
      error: "连接测试失败，请检查网络或超时设置",
      latency_ms,
    });
  }
}
