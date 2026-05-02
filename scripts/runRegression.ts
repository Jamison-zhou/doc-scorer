// scripts/runRegression.ts
//
// L3 回归 CLI:跑 samples/presales-{flawed,good}/*.docx,对每条样本读对应
// samples/expected/<basename>.expected.json,执行端到端 detection pipeline,
// 用 matchExpected (Task 18) 比对,输出 PASS/FAIL 表格 + .scratch/regression-*.json。
//
// 用法:
//   npm run regression                  # 跑全部样本
//   npm run regression -- nanrui        # 只跑 basename 含 "nanrui" 的样本
//   npm run regression -- --dry-run     # 仅枚举样本+读 expected,不调 LLM(用于离线烟雾测试)
//
// Phase G(P2 Task 20):Docker/DB 未装时,字典与 LLM 都从代码常量/env 读取,
// 不依赖 DB。等 P3 Docker 装好+seed 完成,再切回 createLLMFromActiveConfig + configStore。
import { config as loadDotenv } from "dotenv";
loadDotenv({ path: ".env.local" });

import { promises as fs } from "node:fs";
import path from "node:path";
import { parseDocument } from "../lib/platform/docParser";
import { createLLMFromEnv } from "../lib/platform/llm";
import { runDetectionPipeline } from "../lib/domain/pipeline";
import { DEFAULT_DICTS } from "../lib/domain/detectors/defaults";
import { matchExpected } from "./lib/regressionMatcher";
import type { ExpectedSpec, MatchResult } from "./lib/regressionMatcher";
import type { DetectionReport } from "../lib/domain/types";

// Phase G Task 20b: 把 detection report 一并落盘,便于离线 calibration。
// MatchResult + 全量 detection report(global_warnings + requirement_groups + meta)。
type ResultWithReport = MatchResult & { report: DetectionReport };

const SAMPLES_ROOT = path.resolve(__dirname, "..", "samples");
const FLAWED_DIR = path.join(SAMPLES_ROOT, "presales-flawed");
const GOOD_DIR = path.join(SAMPLES_ROOT, "presales-good");
const EXPECTED_DIR = path.join(SAMPLES_ROOT, "expected");

async function findSamples(): Promise<Array<{ docxPath: string; expectedPath: string; basename: string }>> {
  const samples: Array<{ docxPath: string; expectedPath: string; basename: string }> = [];

  for (const dir of [FLAWED_DIR, GOOD_DIR]) {
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      continue;
    }
    for (const f of entries) {
      if (!f.endsWith(".docx")) continue;
      const basename = f.replace(/\.docx$/, "");
      const expectedPath = path.join(EXPECTED_DIR, `${basename}.expected.json`);
      try {
        await fs.access(expectedPath);
      } catch {
        console.warn(`[skip] no expected.json for ${f}`);
        continue;
      }
      samples.push({ docxPath: path.join(dir, f), expectedPath, basename });
    }
  }
  return samples.sort((a, b) => a.basename.localeCompare(b.basename));
}

async function runOne(
  docxPath: string,
  expectedPath: string,
  basename: string
): Promise<ResultWithReport> {
  console.log(`\n--- Running ${basename} ---`);
  const buf = await fs.readFile(docxPath);
  // P1 parseDocument 返回 { text, format }；流水线接受 string
  const parsed = await parseDocument(buf, basename + ".docx");
  const rawText = parsed.text;

  const llm = createLLMFromEnv();
  const report = await runDetectionPipeline(rawText, llm, DEFAULT_DICTS);

  const expRaw = JSON.parse(await fs.readFile(expectedPath, "utf-8")) as ExpectedSpec;
  const result = matchExpected(report, expRaw);

  console.log(
    `[${result.passed ? "PASS" : "FAIL"}] ${basename}: must_hit=${(result.must_hit_rate * 100).toFixed(0)}%, total=${result.total_issues}, range_ok=${result.total_in_range}`
  );
  if (!result.passed) {
    for (const v of result.violations) console.log(`    - ${v}`);
  }
  return { ...result, report };
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const filter = args.find((a) => !a.startsWith("--")); // 第一个非 --flag 参数

  const samples = await findSamples();
  if (samples.length === 0) {
    console.error("No samples found in samples/. expected.json must exist next to docx.");
    process.exit(1);
  }
  const targets = filter ? samples.filter((s) => s.basename.includes(filter)) : samples;
  console.log(`Running ${targets.length} sample(s)${dryRun ? " (dry-run, no LLM calls)" : ""}...`);

  if (dryRun) {
    // dry-run 仅校验:样本可枚举 + expected.json 可解析。不调 LLM、不跑 pipeline。
    for (const s of targets) {
      const expRaw = JSON.parse(await fs.readFile(s.expectedPath, "utf-8")) as ExpectedSpec;
      console.log(`  [DRY] ${s.basename}: must_hit=${expRaw.min_issues_must_hit.length}, must_not_hit=${expRaw.must_not_hit.length}, range=[${expRaw.tolerable_total_range.join(",")}]`);
    }
    console.log(`\nDry-run OK: ${targets.length} sample(s) discoverable, expected.json parseable.`);
    process.exit(0);
  }

  const results: ResultWithReport[] = [];
  for (const s of targets) {
    try {
      results.push(await runOne(s.docxPath, s.expectedPath, s.basename));
    } catch (e) {
      console.error(`[ERROR] ${s.basename}:`, e);
      results.push({
        sample: s.basename,
        passed: false,
        must_hit_rate: 0,
        total_issues: 0,
        total_in_range: false,
        violations: [`exception: ${e instanceof Error ? e.message : String(e)}`],
        // 异常路径下,report 用空骨架占位以便 dump 时类型一致
        report: {
          project_name: "",
          global_warnings: [],
          requirement_groups: [],
          meta: {
            total_issues: 0,
            severity_counts: { high: 0, mid: 0, low: 0 },
            elapsed_ms: 0,
            llm_calls: 0,
            detector_versions: {},
          },
        },
      });
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  const passRate = total > 0 ? passed / total : 0;
  console.log(`\n=== Summary ===`);
  console.log(`${passed}/${total} samples passed (${(passRate * 100).toFixed(0)}%)`);
  console.log(`Spec §9.5 上线指标:L3 总样本通过率 ≥ 90%`);

  // 写 .scratch/regression-{timestamp}.json
  const outDir = path.resolve(__dirname, "..", ".scratch");
  await fs.mkdir(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(outDir, `regression-${stamp}.json`);
  await fs.writeFile(outFile, JSON.stringify({ summary: { passed, total, passRate }, results }, null, 2));
  console.log(`Detail: ${outFile}`);

  process.exit(passed === total ? 0 : 1);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
