# Verification Report Boundaries

## Goal

Reduce `app/detect/[id]/VerificationReportView.tsx` by moving verification-specific helpers, grouped issue rendering, and rerun confirmation UI into focused modules.

## Tasks

1. Add verification view-model helpers.
   - Date formatting.
   - Severity label/color helpers.
   - Adoption percentage calculation.
   - Issue status grouping.
   - Large-change review suggestion calculation.

2. Extract grouped issue UI.
   - Move adoption bar.
   - Move issue result row.
   - Move issue group accordion.

3. Extract rerun confirmation modal.
   - Preserve focus handling.
   - Preserve Escape and overlay close behavior.

4. Verify.
   - Add helper tests.
   - Run targeted report tests.
   - Run full tests and production build.
