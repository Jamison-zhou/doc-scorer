-- DetectionRun.created_at: 配额计数从 file.uploaded_at 切到 run 自身创建时间
-- 修 rerun 复用旧 file 时配额绕过的 bug (file.uploaded_at 是昨天 → 不进今日 count)

ALTER TABLE "DetectionRun" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 历史数据回填:用 file.uploaded_at 做近似(对存量 run,started_at 可能 null)
UPDATE "DetectionRun" r
SET "created_at" = f."uploaded_at"
FROM "UploadedFile" f
WHERE r."file_id" = f."id"
  AND r."created_at" > f."uploaded_at";

CREATE INDEX "DetectionRun_user_id_created_at_idx" ON "DetectionRun"("user_id", "created_at");
