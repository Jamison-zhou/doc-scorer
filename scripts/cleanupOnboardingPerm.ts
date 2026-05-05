/**
 * 清理 module:onboarding 残留权限 (一次性脚本)
 */
export {};

async function main(): Promise<void> {
  const dotenv = await import("dotenv");
  dotenv.config({ path: ".env.local" });
  const { db } = await import("../lib/platform/db");

  const result = await db.rolePermission.deleteMany({
    where: { permission: "module:onboarding" },
  });
  console.log(`✅ 删除 ${result.count} 条 module:onboarding 权限`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("❌ failed:", e);
    process.exit(1);
  });
