/**
 * prisma seed —— `npm run db:seed` 入口
 *
 * 任务:
 *   1. upsert SEED_ADMIN_* 超级管理员账号(从 .env 读)
 *   2. upsert active LLMConfig(从 .env 当前 default provider 同步)
 *
 * 这一步**必须**做,否则:
 *   - admin 账号不存在 → 无法登录管理端
 *   - 无 active LLMConfig → detector pipeline 抛 "No active LLMConfig in DB" 错
 *
 * 用法:
 *   npm run db:seed
 *
 * 幂等:upsert by email/name,重复跑只更新不重复创建。
 *
 * 实施细节:用动态 import 是为了让 dotenv 先加载 .env.local 再让
 * lib/platform/db 在 module evaluation 时拿到正确的 DATABASE_URL。
 * (静态 ESM import 是 hoisted 的,会在 dotenv 之前求值 → SASL 错。)
 */

export {};

async function main(): Promise<void> {
  // 生产环境守卫：防止误跑 seed 回滚 admin 密码
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_PROD_SEED) {
    throw new Error(
      "生产环境跑 seed 需 ALLOW_PROD_SEED=1。" +
        "请确认已了解 seed 会重置 admin 账号元信息后，再设置该环境变量。"
    );
  }

  const dotenv = await import("dotenv");
  dotenv.config({ path: ".env.local" });

  console.log("🌱 seeding doc-scorer db…");

  const { db } = await import("../lib/platform/db");
  const bcrypt = (await import("bcryptjs")).default;
  const { encryptApiKey } = await import("../lib/platform/llm");
  const { getConfig } = await import("../lib/platform/config");
  const { BCRYPT_ROUNDS } = await import("../lib/platform/auth");

  // ---- 1. seed admin ----
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMeOnFirstLogin";
  const name = process.env.SEED_ADMIN_NAME ?? "超级管理员";
  const password_hash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const admin = await db.user.upsert({
    where: { email },
    // update 不写 password_hash：防止误跑 seed 把已改过的 admin 密码静默回退
    update: { name, role: "admin", is_active: true },
    create: {
      email,
      name,
      role: "admin",
      is_active: true,
      password_hash,
      daily_quota: 100,
      password_must_change: true, // 首次部署后强制管理员改密
    },
    select: { id: true, email: true, name: true, role: true },
  });
  console.log(`✅ admin: ${admin.email} (${admin.id})`);

  // ---- 2. seed LLMConfig ----
  let cfg: ReturnType<typeof getConfig>;
  try {
    cfg = getConfig();
  } catch (e) {
    console.warn(
      `⚠️  跳过 LLMConfig seed:.env 缺 LLM 配置 (${e instanceof Error ? e.message : "unknown"})`,
    );
    console.log("✨ seed done (admin only).");
    return;
  }

  const useXiaomi = cfg.defaultProvider === "xiaomi" && cfg.xiaomi;
  const useMoonshot = cfg.defaultProvider === "moonshot" && cfg.moonshot;

  if (!useXiaomi && !useMoonshot) {
    console.warn("⚠️  跳过 LLMConfig seed:.env 中 default provider 无对应 API key");
    console.log("✨ seed done (admin only).");
    return;
  }

  const provider = useXiaomi ? "xiaomi" : "moonshot";
  const src = useXiaomi ? cfg.xiaomi! : cfg.moonshot!;
  const encrypted = encryptApiKey(src.apiKey, cfg.llmEncryption.key);
  const llmName = `${provider}-default`;

  // 全表 active 清零(保证 active 唯一)
  await db.lLMConfig.updateMany({ data: { is_active: false } });

  const llm = await db.lLMConfig.upsert({
    where: { name: llmName },
    update: {
      provider,
      base_url: src.baseUrl,
      api_key_encrypted: encrypted,
      model: src.defaultModel,
      temperature: 0,
      timeout_ms: 30000,
      retries: 2,
      is_active: true,
      updated_by: "seed-script",
    },
    create: {
      name: llmName,
      provider,
      base_url: src.baseUrl,
      api_key_encrypted: encrypted,
      model: src.defaultModel,
      temperature: 0,
      timeout_ms: 30000,
      retries: 2,
      is_active: true,
      updated_by: "seed-script",
    },
    select: { id: true, name: true, provider: true, model: true, is_active: true },
  });
  console.log(`✅ LLMConfig: ${llm.name} active (${llm.provider} · ${llm.model})`);

  // ----- RBAC 默认权限矩阵 -----
  const { DEFAULT_PERMISSIONS } = await import("../lib/platform/permissions");
  const seedActor = "seed-script";
  let permRowsTotal = 0;
  for (const [role, perms] of Object.entries(DEFAULT_PERMISSIONS) as [
    keyof typeof DEFAULT_PERMISSIONS,
    string[],
  ][]) {
    for (const permission of perms) {
      // upsert: 已存在则跳过, 不覆盖 admin 已经手动调整过的权限
      await db.rolePermission.upsert({
        where: { role_permission: { role, permission } },
        update: {},
        create: { role, permission, granted_by: seedActor },
      });
      permRowsTotal++;
    }
  }
  console.log(`✅ RolePermission: seeded ${permRowsTotal} default rows (upsert,不覆盖现有)`);

  console.log("✨ seed done.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("❌ seed failed:", e);
    process.exit(1);
  });
