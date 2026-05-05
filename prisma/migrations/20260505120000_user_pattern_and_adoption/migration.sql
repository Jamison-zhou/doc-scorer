-- Migration: UserPattern 表 + DetectionRun.adoption_rate / prev_run_id
-- #A 个人化反馈循环 + #C 采纳率追踪

-- CreateTable: UserPattern
CREATE TABLE "UserPattern" (
    "id"             TEXT NOT NULL,
    "user_id"        TEXT NOT NULL,
    "category"       TEXT NOT NULL,
    "hit_count"      INTEGER NOT NULL DEFAULT 0,
    "last_30d_count" INTEGER NOT NULL DEFAULT 0,
    "prev_30d_count" INTEGER NOT NULL DEFAULT 0,
    "last_seen_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"     TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPattern_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: unique (user_id, category)
CREATE UNIQUE INDEX "UserPattern_user_id_category_key" ON "UserPattern"("user_id", "category");

-- CreateIndex: user_id lookup
CREATE INDEX "UserPattern_user_id_idx" ON "UserPattern"("user_id");

-- AddForeignKey: UserPattern.user_id → User.id (cascade delete)
ALTER TABLE "UserPattern" ADD CONSTRAINT "UserPattern_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: DetectionRun — add prev_run_id, adoption_rate
ALTER TABLE "DetectionRun" ADD COLUMN "prev_run_id"   TEXT;
ALTER TABLE "DetectionRun" ADD COLUMN "adoption_rate" DOUBLE PRECISION;
