/**
 * scripts/importPatternCandidates.ts —— 把 sonnet 的 14 份 pattern markdown 灌入 PatternCandidate 表
 *
 * 来源:.scratch/pattern-candidates/*.md (gitignored,sonnet 扫 199 份真实需求归纳产出)
 *
 * 用法:
 *   node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/importPatternCandidates.ts [--dry-run]
 *   或简写:npx tsx scripts/importPatternCandidates.ts [--dry-run]
 *
 * 解析规则(每份 .md):
 *   - name        = 第一行 H1 (`# xxx`)
 *   - topic       = 文件名去 .md (例如 video-aggregation)
 *   - content     = 整个 markdown body (原样保留,含 H1)
 *   - reuse_count = "## 出现频次" 段下方 "- 在 N/199 份..." 抽 N
 *   - source_files = "## 来源文档" 表格第一列(去掉表头 / 分隔行)
 *   - industries  = "- 行业分布:xxx" 抽出后按常见分隔切分
 *
 * upsert by topic(unique 唯一键):重复跑只更新内容,不重复建。
 *
 * --dry-run 只打印 parse 结果,不写库。
 */

import { config as loadDotenv } from "dotenv";
import path from "node:path";
import fs from "node:fs";

loadDotenv({ path: path.resolve(__dirname, "..", ".env.local") });

// 见 seed-roster.ts 注释:延迟到 loadDotenv 之后才 import db。
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { db } = require("../lib/platform/db") as typeof import("../lib/platform/db");
// Prisma 7 的 Nullable Json 字段必须用 Prisma.JsonNull 显式表达 null,不能传 ts null
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Prisma } = require("../lib/generated/prisma") as typeof import("../lib/generated/prisma");

interface ParsedPattern {
  topic: string;
  name: string;
  content: string;
  reuse_count: number;
  source_files: string[];
  industries: string[];
  source_path: string;
}

function parseMarkdown(filePath: string): ParsedPattern | null {
  const raw = fs.readFileSync(filePath, "utf-8");
  const topic = path.basename(filePath, ".md");

  // H1
  const h1 = raw.match(/^#\s+(.+)$/m);
  if (!h1) {
    console.warn(`✗ ${topic}: 无 H1 标题,跳过`);
    return null;
  }
  const name = h1[1].trim();

  // reuse_count: 在 "## 出现频次" 段下找 "N/199 份"
  // 主体格式: "- 在 N/199 份文档中出现",但有些文件(如 payment-integration)
  // 用 "- 支付对接(扫码支付):22/199 份文档;…6/199 份文档" 多个数字组合;
  // 兜底:在出现频次段内取所有 "N/199 份" 的最大值,视为综合覆盖度。
  const freqSecMatch = raw.match(/##\s*出现频次[\s\S]*?(?=\n##\s|$)/);
  const freqText = freqSecMatch ? freqSecMatch[0] : raw;
  const allCounts = Array.from(freqText.matchAll(/(\d+)\s*\/\s*\d+\s*份/g)).map((m) =>
    parseInt(m[1], 10),
  );
  if (allCounts.length === 0) {
    console.warn(`✗ ${topic}: 解析不到 reuse_count,跳过`);
    return null;
  }
  const reuse_count = Math.max(...allCounts);

  // industries: 找 "- 行业分布:xxx" 整行,内容按 中文/英文逗号、顿号、空格 等切
  const indMatch = raw.match(/[-*]\s*行业分布[：:]\s*(.+)$/m);
  let industries: string[] = [];
  if (indMatch) {
    industries = indMatch[1]
      .split(/[、，,]\s*/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  // source_files: "## 来源文档" 段下的 markdown table
  // 抓段落直到下一个 "## " 或 EOF
  const srcSecMatch = raw.match(/##\s*来源文档[\s\S]*?(?=\n##\s|$)/);
  const source_files: string[] = [];
  if (srcSecMatch) {
    const lines = srcSecMatch[0].split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("|")) continue;
      // 跳过分隔行: |---|---|---|
      if (/^\|[\s|:-]+\|$/.test(t)) continue;
      // 取第一列
      const cols = t.split("|").map((c) => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1);
      const first = cols[0];
      if (!first) continue;
      // 跳过表头(常见: "文件前缀" / "文件名" 等)
      if (/^文件/.test(first) || first === "项目" || first === "客户") continue;
      source_files.push(first);
    }
  }

  return {
    topic,
    name,
    content: raw,
    reuse_count,
    source_files,
    industries,
    source_path: filePath,
  };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const dir = path.resolve(__dirname, "..", ".scratch", "pattern-candidates");

  if (!fs.existsSync(dir)) {
    console.error(`✗ 目录不存在: ${dir}`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f !== "INDEX.md")
    .map((f) => path.join(dir, f))
    .sort();

  console.log(`扫描 ${files.length} 份 .md (排除 INDEX.md) — ${dryRun ? "DRY RUN" : "写库"}\n`);

  let imported = 0;
  let skipped = 0;
  let failed = 0;

  for (const file of files) {
    const p = parseMarkdown(file);
    if (!p) {
      failed++;
      continue;
    }

    if (dryRun) {
      console.log(
        `✓ ${p.name} (topic=${p.topic}, reuse=${p.reuse_count}, sources=${p.source_files.length}, industries=${p.industries.length})`,
      );
      imported++;
      continue;
    }

    // upsert by topic
    const existing = await db.patternCandidate.findUnique({ where: { topic: p.topic } });
    await db.patternCandidate.upsert({
      where: { topic: p.topic },
      create: {
        topic: p.topic,
        name: p.name,
        content: p.content,
        reuse_count: p.reuse_count,
        source_files: p.source_files,
        industries: p.industries.length > 0 ? p.industries : Prisma.JsonNull,
        status: "pending",
      },
      update: {
        // 只更新内容字段;不动 status / promoted_to / reviewer_id
        name: p.name,
        content: p.content,
        reuse_count: p.reuse_count,
        source_files: p.source_files,
        industries: p.industries.length > 0 ? p.industries : Prisma.JsonNull,
      },
    });
    if (existing) {
      console.log(`↻ ${p.name} (reuse=${p.reuse_count}, sources=${p.source_files.length}) [updated]`);
      skipped++;
    } else {
      console.log(`✓ ${p.name} (reuse=${p.reuse_count}, sources=${p.source_files.length})`);
      imported++;
    }
  }

  console.log(`\nimported ${imported}, skipped ${skipped} (already existed, updated content), total ${files.length}, failed ${failed}`);

  await db.$disconnect();
  if (failed > 0) process.exit(2);
}

main().catch((err) => {
  console.error("✗ 失败:", err);
  process.exit(1);
});
