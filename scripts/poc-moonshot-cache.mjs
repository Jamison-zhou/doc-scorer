// scripts/poc-moonshot-cache.mjs
//
// PoC：验证 Moonshot Kimi 是否兼容 OpenAI/Anthropic 风格的
// `cache_control: { type: "ephemeral" }` 字段（在 message 上）。
//
// 跑法（Node 20+，需 --env-file 加载 .env.local）：
//   "C:/Users/17751/AppData/Local/nvm/v24.14.1/node.exe" \
//     --env-file=.env.local scripts/poc-moonshot-cache.mjs
//
// 关注点：
// - usage 中是否出现 cached_tokens / prompt_cache_hit_tokens /
//   cache_creation_input_tokens / 类似 cache 相关字段
// - 第二次调用是否命中 cache（cached > 0）
// - 是否被 400 拒绝（说明字段被严格校验）

import OpenAI from "openai";
import { readFileSync } from "fs";

const client = new OpenAI({
  apiKey: process.env.AI_API_KEY,
  baseURL: process.env.AI_BASE_URL,
});

const skillContent = readFileSync(
  ".skills/presales-full-review/SKILL.md",
  "utf-8",
);
// 剥离 frontmatter（如果有）
const systemPrompt = skillContent.replace(/^---\n[\s\S]*?\n---\n/, "").trim();

console.log(
  `[setup] system prompt length = ${systemPrompt.length} chars (~${Math.round(
    systemPrompt.length / 2.5,
  )} tokens approx)`,
);
console.log(
  `[setup] model = ${process.env.AI_MODEL ?? "moonshot-v1-128k"}, baseURL = ${
    process.env.AI_BASE_URL
  }`,
);

async function probe(label) {
  const start = Date.now();
  try {
    const resp = await client.chat.completions.create({
      model: process.env.AI_MODEL ?? "moonshot-v1-128k",
      messages: [
        {
          role: "system",
          content: systemPrompt,
          // OpenAI/Anthropic 风格的 cache_control。Moonshot 是否支持 = 待验证。
          cache_control: { type: "ephemeral" },
        },
        { role: "user", content: "ping" },
      ],
      max_tokens: 50,
      temperature: 0,
    });
    const ms = Date.now() - start;
    console.log(
      `[${label}] usage = ${JSON.stringify(resp.usage)}  latency=${ms}ms`,
    );
    console.log(`[${label}] finish_reason = ${resp.choices?.[0]?.finish_reason}`);
    console.log(
      `[${label}] reply preview = ${JSON.stringify(
        resp.choices?.[0]?.message?.content?.slice(0, 80) ?? "",
      )}`,
    );
    return { ok: true, usage: resp.usage, ms };
  } catch (err) {
    const ms = Date.now() - start;
    console.log(
      `[${label}] ERROR after ${ms}ms: ${err?.status ?? "?"} ${err?.message ?? err}`,
    );
    if (err?.error) {
      console.log(`[${label}] error.body = ${JSON.stringify(err.error)}`);
    }
    return { ok: false, error: err, ms };
  }
}

console.log("=== Probe 1（首次，应建立 cache）===");
const r1 = await probe("first");
await new Promise((r) => setTimeout(r, 1000));
console.log("=== Probe 2（应命中 cache）===");
const r2 = await probe("second");

console.log("\n=== Summary ===");
console.log(JSON.stringify({ first: r1, second: r2 }, null, 2));
