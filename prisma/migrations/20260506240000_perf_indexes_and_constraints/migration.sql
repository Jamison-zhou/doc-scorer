-- Migration: 20260506240000_perf_indexes_and_constraints
-- Purpose: Add 3 performance indexes + 1 CHECK constraint + clean orphan data

-- ────────────────────────────────────────────────────────────
-- P1: LLMCallTrace — composite index for run_id aggregation
-- ────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS "LLMCallTrace_run_id_called_at_idx"
  ON "LLMCallTrace" (run_id, called_at);

-- ────────────────────────────────────────────────────────────
-- P2a: DetectionRun — partial index for completed runs
-- Covers admin/overview aggregation queries (status, completed_at)
-- ────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS "DetectionRun_status_completed_at_idx"
  ON "DetectionRun" (status, completed_at DESC)
  WHERE status = 'completed';

-- ────────────────────────────────────────────────────────────
-- P2b: UploadedFile — (user_id, uploaded_at) for history API + admin pages
-- ────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS "UploadedFile_user_id_uploaded_at_idx"
  ON "UploadedFile" (user_id, uploaded_at DESC);

-- ────────────────────────────────────────────────────────────
-- P2c: UploadedFile — (user_id, filename) for findPrevCompletedRun
-- ────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS "UploadedFile_user_id_filename_idx"
  ON "UploadedFile" (user_id, filename);

-- ────────────────────────────────────────────────────────────
-- Data integrity: clean orphan ProjectCase rows (source='auto', no run_id)
-- ────────────────────────────────────────────────────────────
DELETE FROM "ProjectCase"
  WHERE source = 'auto' AND requirement_run_id IS NULL;

-- ────────────────────────────────────────────────────────────
-- CHECK constraint: auto-sourced cases must reference a run
-- ────────────────────────────────────────────────────────────
ALTER TABLE "ProjectCase"
  ADD CONSTRAINT chk_auto_has_run
  CHECK (source != 'auto' OR requirement_run_id IS NOT NULL);
