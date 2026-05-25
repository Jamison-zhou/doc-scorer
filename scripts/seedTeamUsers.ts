/**
 * 一次性脚本: seed 团队成员账号 (11 人)
 *
 * 跑法: node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/seedTeamUsers.ts
 *
 * 规则:
 *   - 账号 = 中文姓名 (用 <姓名>@xnzn.local 作 email,EMAIL_RE 通过)
 *   - 初始密码见 DEFAULT_INITIAL_PASSWORD (dev 有 fallback, 见 .env.local.example)
 *   - password_must_change = true (首次登录强制改密)
 *   - role: 10 个产品 = pm; 1 个研发部总监 = director
 *   - daily_quota = null (无上限,因为他们都不是 presales)
 *
 * 幂等: 已存在的 email 跳过 (不覆盖已改密的).
 */

export {};

const TEAM = [
  // 10 个产品
  { name: "施新华", role: "pm" },
  { name: "方凯", role: "pm" },
  { name: "毛宏鹏", role: "pm" },
  { name: "白建华", role: "pm" },
  { name: "郭叮叮", role: "pm" },
  { name: "袁志鹏", role: "pm" },
  { name: "赵墨庭", role: "pm" }, // 产品助理 也归 pm
  { name: "董圆媛", role: "pm" },
  { name: "关新", role: "pm" },
  { name: "周剑辉", role: "pm" },
  // 1 研发部总监
  { name: "舒均坤", role: "director" },
] as const;


const EMAIL_DOMAIN = "@xnzn.local";

async function main(): Promise<void> {
  const dotenv = await import("dotenv");
  dotenv.config({ path: ".env.local" });

  const { db } = await import("../lib/platform/db");
  const bcrypt = (await import("bcryptjs")).default;
  const { BCRYPT_ROUNDS } = await import("../lib/platform/auth");
  const { getDefaultInitialPassword } = await import("../lib/platform/defaultInitialPassword");

  console.log(`🌱 seeding ${TEAM.length} team users...`);

  const initialPassword = getDefaultInitialPassword();
  const password_hash = await bcrypt.hash(initialPassword, BCRYPT_ROUNDS);
  let created = 0;
  let skipped = 0;

  for (const member of TEAM) {
    const email = `${member.name}${EMAIL_DOMAIN}`;
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      console.log(`  ⏭ 已存在,跳过: ${member.name} (${email})`);
      skipped++;
      continue;
    }
    // 周剑辉头像 → /avatars/zhoujianhui.png (用户需保存图片到 public/avatars/zhoujianhui.png)
    const avatar_url = member.name === "周剑辉" ? "/avatars/zhoujianhui.png" : null;
    await db.user.create({
      data: {
        email,
        name: member.name,
        role: member.role,
        password_hash,
        password_must_change: true,
        avatar_url,
        is_active: true,
        daily_quota: null, // 无上限 (pm + director)
      },
    });
    console.log(`  ✅ 创建: ${member.name} (${member.role}, ${email})`);
    created++;
  }

  console.log("");
  console.log(`📊 完成: 新建 ${created} 个 / 跳过 ${skipped} 个`);
  console.log(`📌 初始密码: 见 DEFAULT_INITIAL_PASSWORD 环境变量 (dev 未设则用脚本 fallback)`);
  console.log(`📌 登录账号: <姓名>${EMAIL_DOMAIN} (例: 施新华${EMAIL_DOMAIN})`);
  console.log(`📌 首次登录强制改密 (password_must_change=true)`);
  console.log("");
  console.log("⚠️ 周剑辉的头像需保存到 public/avatars/zhoujianhui.png 才能显示");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("❌ seed failed:", e);
    process.exit(1);
  });
