# Admin Ops Page Model Boundary

## Goal

Move deterministic `/admin/ops` presentation rules into a pure model: fixed cutoff dates, latency percentiles, fail rate, AI status text, error aggregation ratios, and token formatting.

## Success Criteria

- [x] Add failing pure unit tests for cutoff dates, latency percentiles, fail rates, AI status, error aggregation, and token formatting.
- [x] Extract an `opsPageModel.ts` beside `/admin/ops/page.tsx`.
- [x] Keep permission checks, database queries, and rendered labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
