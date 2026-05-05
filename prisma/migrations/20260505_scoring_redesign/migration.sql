-- AlterTable: DetectionRun — add score, grade, score_breakdown
-- nullable columns, backward-compatible with existing runs

ALTER TABLE "DetectionRun" ADD COLUMN     "score" INTEGER,
ADD COLUMN     "grade" TEXT,
ADD COLUMN     "score_breakdown" JSONB;
