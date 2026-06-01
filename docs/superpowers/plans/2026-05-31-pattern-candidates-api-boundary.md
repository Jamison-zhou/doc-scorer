# Pattern Candidates API Boundary

## Goal

Move `GET /api/admin/pattern-candidates` status filtering, Prisma list query construction, row serialization, and response-body mapping into a pure route model while preserving permission checks and database access in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for status parsing, where/list query construction, source-file count mapping, date serialization, and list response body.
- [x] Extract a `patternCandidatesRouteModel.ts` beside the route.
- [x] Keep `GET /api/admin/pattern-candidates` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
