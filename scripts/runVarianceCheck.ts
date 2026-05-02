// scripts/runVarianceCheck.ts
// Spec §9.5 上线指标：同 docx 跑 8 次，issues 数标准差 ≤ 2
// 用法: node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/runVarianceCheck.ts [filter]
// 默认 filter = "nanrui"

import { config as loadDotenv } from "dotenv";
import path from "node:path";
loadDotenv({ path: path.resolve(__dirname, "..", ".env.local") });

import { promises as fs } from "node:fs";
import { parseDocument } from "../lib/platform/docParser";
import { createLLMFromEnv } from "../lib/platform/llm";
import { runDetectionPipeline } from "../lib/domain/pipeline";
import { DEFAULT_DICTS } from "../lib/domain/detectors/defaults";

const RUNS = 8;
const STD_THRESHOLD = 2;

function stddev(arr: number[]): number {
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  const variance = arr.reduce((s, x) => s + (x - mean) ** 2, 0) / arr.length;
  return Math.sqrt(variance);
}

async function main() {
  const filter = process.argv[2] ?? "nanrui";
  const samplesDir = path.resolve(__dirname, "..", "samples", "presales-flawed");
  const files = await fs.readdir(samplesDir);
  const target = files.find((f) => f.includes(filter) && f.endsWith(".docx"));
  if (!target) {
    console.error(`No docx found matching '${filter}' in ${samplesDir}`);
    process.exit(1);
  }
  const docxPath = path.join(samplesDir, target);
  const buf = await fs.readFile(docxPath);
  const parsed = await parseDocument(buf, target);
  const rawText = parsed.text;

  console.log(`Running ${target} ${RUNS} times to check variance...`);
  console.log(`Document: ${rawText.length} chars\n`);

  const counts: number[] = [];
  const t0 = Date.now();
  for (let i = 0; i < RUNS; i++) {
    const tRun = Date.now();
    const llm = createLLMFromEnv();
    const report = await runDetectionPipeline(rawText, llm, DEFAULT_DICTS);
    const total =
      report.global_warnings.length +
      report.requirement_groups.reduce((s, g) => s + g.issues.length, 0);
    counts.push(total);
    console.log(`Run ${i + 1}: ${total} issues (${Date.now() - tRun}ms, llm_calls=${report.meta.llm_calls})`);
  }
  console.log(`\nTotal time: ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  const sd = stddev(counts);
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  console.log(`\nIssue counts: ${counts.join(", ")}`);
  console.log(`Min/Mean/Max: ${min} / ${mean.toFixed(2)} / ${max}`);
  console.log(`StdDev: ${sd.toFixed(2)}`);
  console.log(`Spec §9.5 阈值: StdDev ≤ ${STD_THRESHOLD}`);
  console.log(sd <= STD_THRESHOLD ? "✓ PASS" : "✗ FAIL");

  const outDir = path.resolve(__dirname, "..", ".scratch");
  await fs.mkdir(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(outDir, `variance-${stamp}.json`);
  await fs.writeFile(
    outFile,
    JSON.stringify(
      { sample: target, runs: counts, mean, stddev: sd, min, max, threshold: STD_THRESHOLD, passed: sd <= STD_THRESHOLD },
      null,
      2
    )
  );
  console.log(`Detail: ${outFile}`);
  process.exit(sd <= STD_THRESHOLD ? 0 : 1);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
