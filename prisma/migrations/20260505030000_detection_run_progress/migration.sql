-- Add detection progress fields to DetectionRun
-- stage: current processing stage name ("extracting" / "d0_holistic" / "d1_numeric" / "rewriting" / "completed" / "failed")
-- stage_progress: optional 0-100 percentage within the current stage
ALTER TABLE "DetectionRun" ADD COLUMN "stage" TEXT;
ALTER TABLE "DetectionRun" ADD COLUMN "stage_progress" INTEGER;
