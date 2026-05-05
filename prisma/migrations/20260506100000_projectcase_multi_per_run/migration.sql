ALTER TABLE "ProjectCase" ADD COLUMN "archived_requirement_seq" INTEGER NOT NULL DEFAULT 0;

DROP INDEX "ProjectCase_requirement_run_id_key";

CREATE UNIQUE INDEX "ProjectCase_requirement_run_id_archived_requirement_seq_key" ON "ProjectCase"("requirement_run_id", "archived_requirement_seq");
