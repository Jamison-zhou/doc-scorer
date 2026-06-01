# Admin Roster API Boundary

## Goal

Move `GET/POST /api/admin/roster` list query shape, body validation, create payloads, and response bodies into a pure route model while preserving permission checks and database calls in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for list query args, invalid JSON/body errors, single-create parsing, batch-create parsing, create payloads, and success bodies.
- [x] Extract a `rosterRouteModel.ts` beside the route.
- [x] Keep `GET/POST /api/admin/roster` behavior and status codes unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
