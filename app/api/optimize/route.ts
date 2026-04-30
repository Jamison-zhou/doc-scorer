import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { OPTIMIZE_SYSTEM_PROMPT, buildOptimizeUserMessage } from "@/lib/optimizePrompt";
import type { Issue, Requirement } from "@/lib/types";

const client = new OpenAI({
  apiKey: process.env.AI_API_KEY!,
  ...(process.env.AI_BASE_URL ? { baseURL: process.env.AI_BASE_URL } : {}),
});

const DEFAULT_MODEL = "moonshot-v1-128k";

interface OptimizeRequestBody {
  requirements: Requirement[];
  issues: Issue[];
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as OptimizeRequestBody;
    const { requirements, issues } = body;

    if (!Array.isArray(requirements) || !Array.isArray(issues)) {
      return NextResponse.json(
        { error: "请求体必须包含 requirements: [] 和 issues: []" },
        { status: 400 }
      );
    }
    if (issues.length === 0) {
      return NextResponse.json({ rewrites: [], global_recommendations: [], skipped_issue_ids: [] });
    }

    const model = process.env.AI_MODEL ?? DEFAULT_MODEL;

    const completion = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: OPTIMIZE_SYSTEM_PROMPT },
        { role: "user", content: buildOptimizeUserMessage(requirements, issues) },
      ],
      temperature: 0,
      seed: 42,
      max_tokens: 6000,
      response_format: { type: "json_object" },
    });

    const choice = completion.choices[0];
    const raw = choice.message.content ?? "";

    if (choice.finish_reason === "length") {
      return NextResponse.json(
        {
          error: `AI 输出被截断（超过 6000 token 预算）。请减少要应用的 issues 数量，或分批处理。`,
        },
        { status: 500 }
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      try {
        parsed = m ? JSON.parse(m[0]) : null;
      } catch {
        parsed = null;
      }
    }

    if (parsed == null) {
      return NextResponse.json(
        { error: "AI 返回的内容不是合法 JSON，请重试。" },
        { status: 500 }
      );
    }

    return NextResponse.json(parsed);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}
