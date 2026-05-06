/**
 * scripts/scoring-regression.ts
 *
 * 对历史 DetectionRun (status=completed) 跑新评分公式回归分析，产出 markdown 报告。
 *
 * 用法:
 *   node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/scoring-regression.ts
 *   或:
 *   npx tsx scripts/scoring-regression.ts
 */
import { config } from "dotenv";
config({ path: ".env.local", override: true });

// Create a fresh Prisma client in script context (bypasses Next.js global singleton
// which may capture env before dotenv loads)
import { PrismaClient } from "../lib/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import { computeScore } from "../lib/domain/scoring";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const db = new PrismaClient({ adapter, log: ["error"] });
import { promises as fs } from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface RunData {
  id: string;
  filename: string;
  high: number;
  mid: number;
  low: number;
  N: number;
  WDD: number;
  newScore: number;
  newGrade: string;
  oldScore: number | null;
  oldGrade: string | null;
  llmGrade: string | null; // from holistic_report.closing regex
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
// 跟 detectionWorker.ts 同步: 4 级 fallback (LLM > regex > themes-2 > 0)
function extractN(holistic: unknown): number {
  if (!holistic || typeof holistic !== "object") return 0;
  const h = holistic as Record<string, unknown>;

  // Level 1: LLM 显式输出的 requirement_count
  const explicit = h["requirement_count"];
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit >= 1) {
    return Math.floor(explicit);
  }

  const themes = h["themes"];
  if (!Array.isArray(themes)) return 0;

  // Level 2: theme 标题正则 "需求 N:"
  const re = /需求\s*\d+\s*[：:]/;
  let regexCount = 0;
  for (const theme of themes) {
    const title: string =
      typeof theme === "object" && theme !== null && "title" in theme
        ? String((theme as Record<string, unknown>)["title"])
        : "";
    if (re.test(title)) regexCount++;
  }
  if (regexCount >= 1) return regexCount;

  // Level 3: themes.length - 2 (减去 "基础信息" + "全局风险" 元主题)
  const estimate = themes.length - 2;
  if (estimate >= 1) return estimate;

  return 0;
}

function extractLLMGrade(holistic: unknown): string | null {
  if (!holistic || typeof holistic !== "object") return null;
  const h = holistic as Record<string, unknown>;
  const closing = h["closing"];
  if (typeof closing !== "string") return null;
  const m = closing.match(/评级\s*([A-D])\s*级/);
  return m ? m[1] : null;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function average(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function bar(count: number, max: number, width = 30): string {
  if (max === 0) return "";
  const filled = Math.round((count / max) * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

function pct(n: number, total: number): string {
  if (total === 0) return "0.0%";
  return ((n / total) * 100).toFixed(1) + "%";
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log("Fetching completed DetectionRuns from DB...");

  const runs = await db.detectionRun.findMany({
    where: { status: "completed" },
    include: { file: { select: { filename: true } } },
    orderBy: { completed_at: "desc" },
  });

  console.log(`Found ${runs.length} completed runs.`);

  const results: RunData[] = [];

  for (const run of runs) {
    const high = run.high_count ?? 0;
    const mid = run.mid_count ?? 0;
    const low = run.low_count ?? 0;
    const N = extractN(run.holistic_report);
    const llmGrade = extractLLMGrade(run.holistic_report);

    const scored = computeScore({
      high,
      mid,
      low,
      N,
      missingFields: 0, // old runs don't have this
      llmAdjust: 0,     // old runs don't have this
    });

    const WDD = scored.breakdown.WDD;

    results.push({
      id: run.id,
      filename: run.file?.filename ?? "(unknown)",
      high,
      mid,
      low,
      N,
      WDD,
      newScore: scored.finalScore,
      newGrade: scored.grade,
      oldScore: run.score ?? null,
      oldGrade: run.grade ?? null,
      llmGrade,
    });
  }

  // -------------------------------------------------------------------------
  // Statistics
  // -------------------------------------------------------------------------
  const total = results.length;
  const scores = results.map((r) => r.newScore);

  const gradeCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
  for (const r of results) gradeCounts[r.newGrade]++;

  // Histogram buckets 0-9, 10-19, ..., 90-100
  const buckets = Array(10).fill(0);
  for (const s of scores) {
    const idx = Math.min(Math.floor(s / 10), 9);
    buckets[idx]++;
  }
  const maxBucket = Math.max(...buckets);

  const med = median(scores);
  const avg = average(scores);
  const p25 = percentile(scores, 25);
  const p75 = percentile(scores, 75);
  const p95 = percentile(scores, 95);

  // Extreme cases
  const zeroScores = results.filter((r) => r.newScore === 0);
  const highScores = results.filter((r) => r.newScore >= 95);

  // Grade change vs old stored grade
  const gradeChanged = results.filter(
    (r) => r.oldGrade !== null && r.oldGrade !== r.newGrade
  );

  // LLM grade comparison (runs with holistic_report that has closing)
  const withLLMGrade = results.filter((r) => r.llmGrade !== null);
  const llmMatch = withLLMGrade.filter((r) => r.llmGrade === r.newGrade);
  const llmMismatch = withLLMGrade.filter((r) => r.llmGrade !== r.newGrade);

  // -------------------------------------------------------------------------
  // Health flags
  // -------------------------------------------------------------------------
  const dPct = total > 0 ? (gradeCounts["D"] / total) * 100 : 0;
  const aPct = total > 0 ? (gradeCounts["A"] / total) * 100 : 0;

  let healthWarnings = "";
  if (dPct > 50) {
    // Diagnose: high_count vs N
    const dRuns = results.filter((r) => r.newGrade === "D");
    const highDominated = dRuns.filter((r) => r.high >= 3).length;
    const smallN = dRuns.filter((r) => r.N <= 1).length;
    healthWarnings += `\n> **WARNING D 级占比 ${dPct.toFixed(1)}% > 50%**\n`;
    healthWarnings += `> 诊断: D 级 run 中 high≥3 的有 ${highDominated} 条, N≤1(需求数极少)的有 ${smallN} 条。\n`;
    if (highDominated > smallN) {
      healthWarnings += `> 主因: 文档本身高严重度问题多，公式符合预期。\n`;
    } else {
      healthWarnings += `> 主因: N 过小导致 WDD 被放大，考虑检查 N 抽取逻辑。\n`;
    }
  }
  if (aPct > 30) {
    healthWarnings += `\n> **WARNING A 级占比 ${aPct.toFixed(1)}% > 30%，公式可能偏松**\n`;
  }

  const healthOk =
    dPct >= 15 && dPct <= 30
      ? "D 级占比正常"
      : dPct > 30 && dPct <= 50
      ? "D 级占比偏高但在可接受范围"
      : dPct <= 15
      ? "D 级占比偏低，公式可能偏松"
      : "";

  // -------------------------------------------------------------------------
  // Build report
  // -------------------------------------------------------------------------
  const now = new Date();
  const ts = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "_",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
  ].join("");

  const reportFilename = `${ts}_scoring_regression.md`;
  const reportPath = path.resolve(
    __dirname,
    "..",
    ".review-log",
    reportFilename
  );

  // Table helpers
  function tableRow(r: RunData): string {
    return `| ${r.filename} | ${r.high}/${r.mid}/${r.low} | N=${r.N} | WDD=${r.WDD} | ${r.newScore} (${r.newGrade}) |`;
  }

  let report = `# 历史 DetectionRun 评分回归分析报告

**生成时间**: ${now.toISOString()}
**公式版本**: WDD 评分 + 分段线性映射 (后段斜率 ×3, 2026-05-06)
**脚本**: [scripts/scoring-regression.ts](../scripts/scoring-regression.ts)
**注**: missingFields=0, llmAdjust=0 (旧 run 均无这两个字段)

---

## 4.1 总体分布

- **总 run 数**: ${total}
- **等级分布**:

| 等级 | 数量 | 占比 |
|------|------|------|
| A (≥90) | ${gradeCounts["A"]} | ${pct(gradeCounts["A"], total)} |
| B (75-89) | ${gradeCounts["B"]} | ${pct(gradeCounts["B"], total)} |
| C (60-74) | ${gradeCounts["C"]} | ${pct(gradeCounts["C"], total)} |
| D (<60) | ${gradeCounts["D"]} | ${pct(gradeCounts["D"], total)} |

- **分数直方图**:

\`\`\`
${buckets
  .map((cnt, i) => {
    const label = i < 9 ? `${i * 10}-${i * 10 + 9} ` : "90-100";
    return `${label.padEnd(7)} | ${bar(cnt, maxBucket)} ${cnt}`;
  })
  .join("\n")}
\`\`\`

- **统计量**:
  - 中位数: ${med.toFixed(1)}
  - 平均数: ${avg.toFixed(1)}
  - P25: ${p25.toFixed(1)}
  - P75: ${p75.toFixed(1)}
  - P95: ${p95.toFixed(1)}

---

## 4.2 极端值 case

### 分数 = 0 的 run (${zeroScores.length} 条)

${
  zeroScores.length === 0
    ? "_无_"
    : `| 文件名 | h/m/l | N | WDD | 分数(等级) |
|--------|-------|---|-----|------------|
${zeroScores.map(tableRow).join("\n")}`
}

### 分数 ≥ 95 的 run (${highScores.length} 条)

${
  highScores.length === 0
    ? "_无_"
    : `| 文件名 | h/m/l | N | WDD | 分数(等级) |
|--------|-------|---|-----|------------|
${highScores.map(tableRow).join("\n")}`
}

### 等级跨档: 旧 grade vs 新 grade 不同 (${gradeChanged.length} 条)

${
  gradeChanged.length === 0
    ? "_无存储旧 grade 与新公式不同的 run_"
    : `| 文件名 | h/m/l | N | WDD | 旧 grade | 新 grade | 新分数 |
|--------|-------|---|-----|----------|----------|--------|
${gradeChanged
  .map(
    (r) =>
      `| ${r.filename} | ${r.high}/${r.mid}/${r.low} | ${r.N} | ${r.WDD} | ${r.oldGrade} | ${r.newGrade} | ${r.newScore} |`
  )
  .join("\n")}`
}

---

## 4.3 健康度判断

| 等级 | 期望范围 | 实际占比 | 状态 |
|------|----------|----------|------|
| A | 5-15% | ${pct(gradeCounts["A"], total)} | ${aPct >= 5 && aPct <= 15 ? "正常" : aPct > 15 ? (aPct > 30 ? "偏高 ⚠" : "偏高") : "偏低"} |
| B | 25-40% | ${pct(gradeCounts["B"], total)} | ${(gradeCounts["B"] / total) * 100 >= 25 && (gradeCounts["B"] / total) * 100 <= 40 ? "正常" : "偏离"} |
| C | 30-45% | ${pct(gradeCounts["C"], total)} | ${(gradeCounts["C"] / total) * 100 >= 30 && (gradeCounts["C"] / total) * 100 <= 45 ? "正常" : "偏离"} |
| D | 15-30% | ${pct(gradeCounts["D"], total)} | ${dPct >= 15 && dPct <= 30 ? "正常" : dPct > 30 ? (dPct > 50 ? "严重偏高 ⚠" : "偏高") : "偏低"} |

${healthWarnings || `> 健康度: ${healthOk || "等级分布在合理范围内"}`}

---

## 4.4 公式 vs 历史 LLM 评级对比

- **有 LLM 评级的 run 数**: ${withLLMGrade.length} (holistic_report.closing 包含"评级 X 级")
- **一致**: ${llmMatch.length} 条 (${pct(llmMatch.length, withLLMGrade.length)})
- **不一致**: ${llmMismatch.length} 条 (${pct(llmMismatch.length, withLLMGrade.length)})

${
  llmMismatch.length === 0
    ? "_无不一致_"
    : `### 跨档 case 列表 (LLM grade vs 公式 grade)

| 文件名 | h/m/l | N | WDD | LLM grade | 公式 grade | 公式分数 |
|--------|-------|---|-----|-----------|------------|--------|
${llmMismatch
  .map(
    (r) =>
      `| ${r.filename} | ${r.high}/${r.mid}/${r.low} | ${r.N} | ${r.WDD} | ${r.llmGrade} | ${r.newGrade} | ${r.newScore} |`
  )
  .join("\n")}`
}

---

_报告由 [scripts/scoring-regression.ts](../scripts/scoring-regression.ts) 自动生成_
`;

  await fs.writeFile(reportPath, report, "utf-8");
  console.log(`\nReport written to: .review-log/${reportFilename}`);

  // Print summary to console
  console.log("\n=== SUMMARY ===");
  console.log(`Total runs: ${total}`);
  console.log(
    `A: ${gradeCounts["A"]} (${pct(gradeCounts["A"], total)})  B: ${gradeCounts["B"]} (${pct(gradeCounts["B"], total)})  C: ${gradeCounts["C"]} (${pct(gradeCounts["C"], total)})  D: ${gradeCounts["D"]} (${pct(gradeCounts["D"], total)})`
  );
  console.log(`Median: ${med.toFixed(1)}, Avg: ${avg.toFixed(1)}, P25: ${p25.toFixed(1)}, P75: ${p75.toFixed(1)}`);
  console.log(
    `LLM grade match rate: ${pct(llmMatch.length, withLLMGrade.length)} (${llmMatch.length}/${withLLMGrade.length})`
  );

  await db.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
