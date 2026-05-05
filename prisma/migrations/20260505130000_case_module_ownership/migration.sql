-- Migration: case_module_ownership
-- Adds owner tracking + access/archive timestamps to ProjectCase and StandardModule

-- ProjectCase: owner, last_accessed, archived
ALTER TABLE "ProjectCase" ADD COLUMN "owner_id" TEXT;
ALTER TABLE "ProjectCase" ADD COLUMN "last_accessed_at" TIMESTAMP(3);
ALTER TABLE "ProjectCase" ADD COLUMN "archived_at" TIMESTAMP(3);

-- ProjectCase: foreign key to User (owner)
ALTER TABLE "ProjectCase" ADD CONSTRAINT "ProjectCase_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ProjectCase: indexes
CREATE INDEX "ProjectCase_owner_id_idx" ON "ProjectCase"("owner_id");
CREATE INDEX "ProjectCase_archived_at_idx" ON "ProjectCase"("archived_at");

-- StandardModule: owner, usage stats, archived
ALTER TABLE "StandardModule" ADD COLUMN "owner_id" TEXT;
ALTER TABLE "StandardModule" ADD COLUMN "usage_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "StandardModule" ADD COLUMN "last_used_at" TIMESTAMP(3);
ALTER TABLE "StandardModule" ADD COLUMN "archived_at" TIMESTAMP(3);

-- StandardModule: foreign key to User (owner)
ALTER TABLE "StandardModule" ADD CONSTRAINT "StandardModule_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- StandardModule: indexes
CREATE INDEX "StandardModule_owner_id_idx" ON "StandardModule"("owner_id");
CREATE INDEX "StandardModule_usage_count_idx" ON "StandardModule"("usage_count");
