# Admin Home Model Boundary

## Goal

Move deterministic `/admin` overview helpers out of the server component into a pure model: range parsing, daily count filling, AI status mapping, and sparkline values.

## Success Criteria

- [x] Add failing pure unit tests for range parsing, daily count filling, AI status, and sparkline helpers.
- [x] Extract an `adminHomeModel.ts` beside the page.
- [x] Keep `/admin` data loading, permissions, and rendering behavior unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
