/**
 * scripts/seed-roster.ts —— 花名册种子数据(P4 W2 register)
 *
 * 用法:
 *   node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/seed-roster.ts
 *
 * 行为:
 *   - 清空现有 EmployeeRoster(已注册关联的会被 SET NULL,User 不删)
 *   - 插入下面 110 行花名册数据
 *   - 注册时按 (department, name) 查找
 *
 * 数据来源:用户 P4 W2 提供(7 个部门,~110 人)。
 * Admin 后期通过 M0 管理端 UI 增删改(P4 W5)。
 */

import { config as loadDotenv } from "dotenv";
import path from "node:path";
loadDotenv({ path: path.resolve(__dirname, "..", ".env.local") });

// Dynamic import: db.ts 在 import 时立即初始化 PrismaPg(读 process.env.DATABASE_URL),
// ES module import 是 hoisted 的,会比 loadDotenv 先执行 → DATABASE_URL undefined → SASL 失败。
// 用 require 或动态 import 强制延迟到 loadDotenv 之后。
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { db } = require("../lib/platform/db") as typeof import("../lib/platform/db");

interface RosterEntry {
  department: string;
  name: string;
}

const ROSTER: RosterEntry[] = [
  // 销售部-华东大区-华东技术 (24 人)
  ...["任家震", "潮欢", "潘梦雷", "何永恩", "王雪建", "王志强", "刘显飞", "王浩", "周天", "吴正宇",
      "夏宝超", "李玮超", "吴洋", "高群策", "徐希", "欧阳林", "秦柯", "郭鑫", "霍超", "付佳哲",
      "殷德军", "刘慧敏", "胡浩宁", "袁杰",
  ].map((name) => ({ department: "销售部-华东大区-华东技术", name })),

  // 销售部-华北大区-华北技术 (20 人)
  ...["管鹏", "卫于宾", "谭福鑫", "吕玉柱", "饶翔", "李磊", "周俊杰", "刘朝阳", "李世龙", "羊志翔",
      "朱光", "武一强", "付恒", "杨兵兵", "王建强", "谷乾坤", "刘跃龙", "徐鹏飞", "苗亚伟", "李维安",
  ].map((name) => ({ department: "销售部-华北大区-华北技术", name })),

  // 销售部-广东组-广东技术 (5 人)
  ...["郝满江", "卢佳南", "钟季澄", "梅果", "宋骏川",
  ].map((name) => ({ department: "销售部-广东组-广东技术", name })),

  // 销售部-苏南大区-苏南技术 (23 人)
  ...["高震华", "杜道金", "郭绪光", "施权恒", "张树锋", "俞超", "董王飞", "朱辉", "田恒强", "王志凯",
      "郭磊", "谢菲", "黄超宇", "于皓", "朱家伦", "李春", "王爱泉", "朱之涵", "杨磊", "刘云翔",
      "孙林", "陈坤", "韩玉",
  ].map((name) => ({ department: "销售部-苏南大区-苏南技术", name })),

  // 销售部-西南大区-西南技术 (6 人)
  ...["何鹏", "李志杰", "皮志钦", "何政", "韦泽宇", "陈龙",
  ].map((name) => ({ department: "销售部-西南大区-西南技术", name })),

  // 销售部-大客户组-大客户技术 (24 人)
  ...["吴杰", "许成龙", "吴加林", "刁春峰", "徐永康", "郑智豪", "夏禹", "杨国雄", "师天杰", "徐世杰",
      "于京超", "王道平", "张之函", "丁朝阳", "华德阳", "张庆国", "周其好", "钱坤", "万家琦", "郭有朋",
      "郭泽仁", "王强", "刘剑", "方来文",
  ].map((name) => ({ department: "销售部-大客户组-大客户技术", name })),

  // 销售部-经销商-经销商技术 (8 人)
  ...["郭春鹏", "张贺", "董灏繁", "林福庆", "程嘉安", "王泽楷", "董文浩", "陈鹏",
  ].map((name) => ({ department: "销售部-经销商-经销商技术", name })),
];

async function main() {
  console.log(`Total roster entries to seed: ${ROSTER.length}`);

  // 1. 清空旧花名册(已绑定的 user 留着,只解绑)
  const before = await db.employeeRoster.count();
  console.log(`Existing roster: ${before} rows`);
  await db.employeeRoster.deleteMany({});
  console.log("Cleared existing roster.");

  // 2. 批量插入(分批避免超长 SQL)
  const BATCH = 50;
  for (let i = 0; i < ROSTER.length; i += BATCH) {
    const batch = ROSTER.slice(i, i + BATCH);
    await db.employeeRoster.createMany({
      data: batch.map((entry) => ({
        department: entry.department,
        name: entry.name,
        is_active: true,
      })),
    });
    console.log(`  inserted ${i + batch.length} / ${ROSTER.length}`);
  }

  // 3. 验证
  const after = await db.employeeRoster.count();
  const departments = await db.employeeRoster.findMany({
    distinct: ["department"],
    select: { department: true },
    orderBy: { department: "asc" },
  });
  console.log(`\n✓ Done. ${after} rows seeded across ${departments.length} departments:`);
  for (const d of departments) {
    const count = await db.employeeRoster.count({ where: { department: d.department } });
    console.log(`  - ${d.department}: ${count}`);
  }

  await db.$disconnect();
}

main().catch((e) => {
  console.error("Seed failed:", e);
  db.$disconnect().finally(() => process.exit(1));
});
