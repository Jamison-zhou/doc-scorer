/**
 * RBAC 默认权限矩阵 seed (独立脚本)
 *
 * 跑法: node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/seedRbacPermissions.ts
 *
 * 幂等: upsert by (role, permission), 已存在则跳过(不覆盖 admin 手动调过的权限).
 */

export {};

async function main(): Promise<void> {
  const dotenv = await import("dotenv");
  dotenv.config({ path: ".env.local" });

  console.log("🌱 seeding RBAC default permission matrix…");

  const { db } = await import("../lib/platform/db");
  const { DEFAULT_PERMISSIONS } = await import("../lib/platform/permissions");

  const seedActor = "seed-script";
  let total = 0;
  let inserted = 0;
  for (const [role, perms] of Object.entries(DEFAULT_PERMISSIONS) as [
    keyof typeof DEFAULT_PERMISSIONS,
    string[],
  ][]) {
    for (const permission of perms) {
      total++;
      const existing = await db.rolePermission.findUnique({
        where: { role_permission: { role, permission } },
      });
      if (!existing) {
        await db.rolePermission.create({
          data: { role, permission, granted_by: seedActor },
        });
        inserted++;
      }
    }
  }
  console.log(`✅ RBAC seed: 默认矩阵共 ${total} 条权限, 新增 ${inserted} 条 (其余已存在不覆盖)`);
  console.log("✨ done.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("❌ RBAC seed failed:", e);
    process.exit(1);
  });
