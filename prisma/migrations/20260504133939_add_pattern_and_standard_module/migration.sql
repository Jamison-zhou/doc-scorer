-- CreateEnum
CREATE TYPE "PatternStatus" AS ENUM ('pending', 'promoted', 'rejected');

-- CreateTable
CREATE TABLE "PatternCandidate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "source_files" JSONB NOT NULL,
    "reuse_count" INTEGER NOT NULL,
    "industries" JSONB,
    "status" "PatternStatus" NOT NULL DEFAULT 'pending',
    "promoted_to" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "reviewer_id" TEXT,
    "reviewed_at" TIMESTAMP(3),

    CONSTRAINT "PatternCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StandardModule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" TEXT NOT NULL DEFAULT 'v1.0',
    "description" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "promoted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "promoted_by" TEXT NOT NULL,

    CONSTRAINT "StandardModule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PatternCandidate_topic_key" ON "PatternCandidate"("topic");

-- CreateIndex
CREATE UNIQUE INDEX "PatternCandidate_promoted_to_key" ON "PatternCandidate"("promoted_to");

-- CreateIndex
CREATE INDEX "PatternCandidate_status_idx" ON "PatternCandidate"("status");

-- CreateIndex
CREATE INDEX "PatternCandidate_reuse_count_idx" ON "PatternCandidate"("reuse_count");

-- CreateIndex
CREATE UNIQUE INDEX "StandardModule_name_key" ON "StandardModule"("name");

-- CreateIndex
CREATE INDEX "StandardModule_is_active_idx" ON "StandardModule"("is_active");

-- AddForeignKey
ALTER TABLE "PatternCandidate" ADD CONSTRAINT "PatternCandidate_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatternCandidate" ADD CONSTRAINT "PatternCandidate_promoted_to_fkey" FOREIGN KEY ("promoted_to") REFERENCES "StandardModule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
