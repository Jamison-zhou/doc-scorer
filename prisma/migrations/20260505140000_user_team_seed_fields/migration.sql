-- User 加 password_must_change + avatar_url + daily_quota nullable
ALTER TABLE "User" ADD COLUMN "password_must_change" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "avatar_url" TEXT;
ALTER TABLE "User" ALTER COLUMN "daily_quota" DROP NOT NULL;

-- 现有 admin/director/pm/legacy 角色用户改成无上限 (NULL)
UPDATE "User"
   SET "daily_quota" = NULL
 WHERE "role" IN ('admin','director','pm','product','product_new','region_pm','standards_pm');

-- 现有 presales 用户保持 20
UPDATE "User"
   SET "daily_quota" = 20
 WHERE "role" = 'presales';
