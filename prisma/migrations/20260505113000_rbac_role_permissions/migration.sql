-- AlterEnum: Role 加 4 个新值 (向后兼容,旧 product/admin/presales 保留)
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'product_new';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'region_pm';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'standards_pm';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'director';

-- AlterTable: User 加 region + onboarded_at
ALTER TABLE "User" ADD COLUMN "region" TEXT;
ALTER TABLE "User" ADD COLUMN "onboarded_at" TIMESTAMP(3);

-- CreateTable: RolePermission
CREATE TABLE "RolePermission" (
    "id" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "permission" TEXT NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "granted_by" TEXT NOT NULL,
    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RolePermission_role_permission_key" ON "RolePermission"("role", "permission");
CREATE INDEX "RolePermission_role_idx" ON "RolePermission"("role");

-- CreateTable: RolePermissionAuditLog
CREATE TABLE "RolePermissionAuditLog" (
    "id" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "permission" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RolePermissionAuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RolePermissionAuditLog_at_idx" ON "RolePermissionAuditLog"("at");
CREATE INDEX "RolePermissionAuditLog_role_idx" ON "RolePermissionAuditLog"("role");
