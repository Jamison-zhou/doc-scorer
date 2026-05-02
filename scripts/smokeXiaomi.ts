/**
 * Smoke test: 实际打 1 次 Xiaomi MiMo LLM API，验证 createLLMFromEnv() 通路。
 * 用法：node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/smokeXiaomi.ts
 */
import { config as loadDotenv } from "dotenv";
loadDotenv({ path: ".env.local" });

import { createLLMFromEnv } from "../lib/platform/llm";

async function main() {
  const llm = createLLMFromEnv();

  console.log("→ 调 Xiaomi MiMo: 'hello, return JSON {ok:true}'");
  const t0 = Date.now();
  const result = await llm.call<{ ok: boolean }>({
    system: "你只输出 JSON，不要包裹 markdown。",
    user: "请回复 {\"ok\": true}",
    jsonSchema: { type: "object" },
    temperature: 0,
    timeout: 30_000,
    traceContext: { stage: "smoke" },
  });

  console.log(`✓ 耗时 ${Date.now() - t0}ms`);
  console.log(`  text: ${result.text}`);
  console.log(`  json:`, result.json);
  console.log(`  usage: input=${result.usage.input}, output=${result.usage.output}`);
  console.log(`  cached: ${result.cached}`);

  if (!result.json || result.json.ok !== true) {
    console.error("✗ 模型未按指令返回 {ok:true}");
    process.exit(1);
  }
  console.log("\n✓ smoke 通过 — Xiaomi MiMo client 可用");
}

main().catch((e) => {
  console.error("✗ smoke 失败:", e);
  process.exit(1);
});
