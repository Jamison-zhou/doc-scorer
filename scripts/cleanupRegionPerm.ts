/**
 * 清理 module:region 残留权限 + RolePermissionAuditLog (一次性脚本)
 */
export {};

async function main(): Promise<void> {
  const dotenv = await import("dotenv");
  dotenv.config({ path: ".env.local" });
  const { db } = await import("../lib/platform/db");

  const r1 = await db.rolePermission.deleteMany({
    where: { permission: "module:region" },
  });
  console.log(`✅ 删除 ${r1.count} 条 module:region 权限`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("❌ failed:", e);
    process.exit(1);
  });
