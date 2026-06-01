# Detect Report Page Shell Boundary

## Goal

Move deterministic `/detect/[id]` server-shell helpers out of the route page: compare-id normalization, previous-run fallback selection, compare visibility, rendering-mode selection, completed timestamp formatting, linked-case mapping, and failed-view rendering.

## Success Criteria

- [x] Add a failing pure unit test for compare param normalization, effective compare selection, compare-run visibility, page mode selection, completed timestamp fallback, and solution-attach initial case mapping.
- [x] Extract `reportPageModel.ts` beside `page.tsx`.
- [x] Move failed-view rendering into `ReportPageParts.tsx`.
- [x] Keep auth, database selects, owner/admin visibility, progress/report/verification rendering, compare shell, solution attach section, and labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
