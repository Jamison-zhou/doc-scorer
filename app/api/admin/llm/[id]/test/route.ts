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
import * as llmTestModel from "./llmTestRouteModel";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const a = await requirePermission("action:llm_test");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const c = await db.lLMConfig.findUnique({ where: { id } });
  if (!c) return NextResponse.json(llmTestModel.buildLlmTestNotFoundBody(), { status: 404 });

  let cfg: ReturnType<typeof getConfig>;
  try { cfg = getConfig(); } catch (e) {
    console.error("[/api/admin/llm/[id]/test] getConfig failed:", e);
    return NextResponse.json(llmTestModel.buildLlmTestConfigErrorBody());
  }

  let apiKey: string;
  try {
    apiKey = decryptApiKey(c.api_key_encrypted, cfg.llmEncryption.key);
  } catch (e) {
    console.error("[/api/admin/llm/[id]/test] decrypt failed:", e);
    return NextResponse.json(llmTestModel.buildLlmTestDecryptErrorBody());
  }

  const baseUrl = llmTestModel.getLlmTestBaseUrl(c);

  const t0 = Date.now();
  try {
    const res = await fetch(llmTestModel.getLlmTestEndpoint(baseUrl), {
      method: "POST",
      headers: llmTestModel.buildLlmTestHeaders(apiKey),
      body: JSON.stringify(llmTestModel.buildLlmTestPromptBody(c)),
      signal: AbortSignal.timeout(llmTestModel.getLlmTestTimeoutMs(c.timeout_ms)),
    });
    const latency_ms = Date.now() - t0;
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[/api/admin/llm/[id]/test] upstream HTTP error:", res.status, text.slice(0, 500));
      return NextResponse.json(llmTestModel.buildLlmTestUpstreamErrorBody(res.status, latency_ms));
    }
    const json = (await res.json().catch(() => null)) as llmTestModel.LlmTestJson | null;
    return NextResponse.json(llmTestModel.buildLlmTestSuccessBody(latency_ms, json));
  } catch (e) {
    const latency_ms = Date.now() - t0;
    console.error("[/api/admin/llm/[id]/test] fetch failed:", e);
    return NextResponse.json(llmTestModel.buildLlmTestFetchErrorBody(latency_ms));
  }
}
