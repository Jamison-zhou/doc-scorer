-- AlterTable: ProjectCase 加 standard_module_id 关联 StandardModule
ALTER TABLE "ProjectCase" ADD COLUMN "standard_module_id" TEXT;

-- AddForeignKey
ALTER TABLE "ProjectCase" ADD CONSTRAINT "ProjectCase_standard_module_id_fkey"
  FOREIGN KEY ("standard_module_id") REFERENCES "StandardModule"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
