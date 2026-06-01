# Report View Score And Issues Boundary

## Goal

Reduce `app/detect/[id]/ReportView.tsx` by moving task-focused report UI into small components without changing report behavior.

## Tasks

1. Add shared report labels.
   - Export severity labels.
   - Export detector label formatting.

2. Move score summary UI.
   - Extract `ScoreDial`.
   - Extract `BreakdownBar`.

3. Move issue list UI.
   - Extract `IssueCard`.
   - Extract `IssueSection`.
   - Preserve copy suggestion and false-positive feedback behavior.

4. Verify.
   - Run existing report Markdown tests and LLM/domain tests if imports are affected.
   - Run full test suite.
   - Run production build.
