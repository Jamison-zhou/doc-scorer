/**
 * scripts/autoArchiveStaleCases.ts —— 自动归档 6 个月未访问的案例
 *
 * 条件:
 *   archived_at IS NULL
 *   AND last_accessed_at < now() - 6 months
 *   (last_accessed_at IS NULL 的也归档 — 从未被访问过)
 *
 * 用法:
 *   npx tsx scripts/autoArchiveStaleCases.ts [--dry-run]
 *
 * --dry-run: 只打印,不写入数据库
 *
 * 这是 cron 风格脚本, 不内置 cron scheduler — 由 admin 手动跑或后续接系统 cron:
 *   0 2 * * * npx tsx scripts/autoArchiveStaleCases.ts >> logs/archive.log 2>&1
 */

import { PrismaClient } from "../lib/generated/prisma";

const db = new PrismaClient();
const SIX_MONTHS_AGO = new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000);
const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  console.log(`[autoArchive] 开始执行 (${DRY_RUN ? "dry-run" : "实际写入"})`);
  console.log(`[autoArchive] 归档阈值: last_accessed_at < ${SIX_MONTHS_AGO.toISOString()}`);

  // 找需要归档的案例
  const stale = await db.projectCase.findMany({
    where: {
      archived_at: null,
      OR: [
        { last_accessed_at: null }, // 从未访问
        { last_accessed_at: { lt: SIX_MONTHS_AGO } },
      ],
    },
    select: {
      id: true,
      title: true,
      last_accessed_at: true,
      created_at: true,
    },
    orderBy: { created_at: "asc" },
  });

  if (stale.length === 0) {
    console.log("[autoArchive] 没有需要归档的案例");
    await db.$disconnect();
    return;
  }

  console.log(`[autoArchive] 找到 ${stale.length} 条待归档案例:`);
  for (const c of stale) {
    const lastAccess = c.last_accessed_at
      ? c.last_accessed_at.toISOString().slice(0, 10)
      : "从未访问";
    console.log(`  - [${c.id.slice(0, 12)}] ${c.title} (最后访问: ${lastAccess})`);
  }

  if (DRY_RUN) {
    console.log("[autoArchive] dry-run 模式，跳过写入");
    await db.$disconnect();
    return;
  }

  const ids = stale.map((c) => c.id);
  const now = new Date();
  const result = await db.projectCase.updateMany({
    where: { id: { in: ids } },
    data: { archived_at: now },
  });

  console.log(`[autoArchive] 已归档 ${result.count} 条案例 (archived_at = ${now.toISOString()})`);
  await db.$disconnect();
}

main().catch((err) => {
  console.error("[autoArchive] 执行出错:", err);
  process.exit(1);
});
