# History API Boundary

## Goal

Move `GET /api/history` limit parsing, invalid-input body, Prisma query construction, no-store headers, and response-body mapping into a pure route model while preserving authentication and database access in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for limit parsing, invalid limit body, query construction, no-store headers, and runs response body.
- [x] Extract a `historyRouteModel.ts` beside the route.
- [x] Keep `GET /api/history` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
