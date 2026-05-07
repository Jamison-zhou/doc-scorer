-- R1: 加 project_name 列给列表查询用 + 历史回填
-- 避免列表查询拉整份 detection_report JSON（单条 50-300 KB）

ALTER TABLE "DetectionRun" ADD COLUMN "project_name" TEXT;

-- 历史数据回填：从 detection_report JSON 的顶层 project_name 字段抽取
UPDATE "DetectionRun"
SET "project_name" = "detection_report"::jsonb->>'project_name'
WHERE "detection_report" IS NOT NULL
  AND "detection_report"::jsonb->>'project_name' IS NOT NULL;

-- 漏索引补全
CREATE INDEX IF NOT EXISTS "DetectionRun_prev_run_id_idx" ON "DetectionRun"("prev_run_id");
CREATE INDEX IF NOT EXISTS "DetectionRun_started_at_idx" ON "DetectionRun"("started_at" DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS "UploadedFile_deleted_at_idx" ON "UploadedFile"("deleted_at");
CREATE INDEX IF NOT EXISTS "UserPattern_user_id_hit_count_idx" ON "UserPattern"("user_id", "hit_count" DESC);

-- 注意：生产环境部署时这些 CREATE INDEX 应改为 CREATE INDEX CONCURRENTLY 避免写锁
-- 50 人 dev/prod 数据量级 < 1s 可接受不带 CONCURRENTLY；但建议生产实施前手改
