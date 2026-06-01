# Admin Overview Model Boundary

## Goal

Move deterministic `/admin/overview` statistics helpers out of the server component into a pure model while preserving permission checks, database queries, and rendering in the page.

## Success Criteria

- [x] Add failing pure unit tests for range parsing, date bounds, row mapping, theme aggregation, and display helpers.
- [x] Extract an `overviewModel.ts` beside the page.
- [x] Keep `/admin/overview` data loading and rendering behavior unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
