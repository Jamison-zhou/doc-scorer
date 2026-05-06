-- Migration: add verification_report + force_full_review to DetectionRun
-- Date: 2026-05-06
-- Ref: .review-log/20260506_verification_mode_design.md §7

ALTER TABLE "DetectionRun"
  ADD COLUMN IF NOT EXISTS "verification_report" JSONB,
  ADD COLUMN IF NOT EXISTS "force_full_review" BOOLEAN NOT NULL DEFAULT false;
