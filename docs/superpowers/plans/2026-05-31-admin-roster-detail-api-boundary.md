# Admin Roster Detail API Boundary

## Goal

Move `PATCH/DELETE /api/admin/roster/[id]` body validation, delete-mode selection, update payloads, and small response bodies into a pure route model while preserving permission checks and database calls in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for invalid JSON/input bodies, PATCH parsing, empty PATCH blocker, soft-delete selection, update payloads, and success/not-found bodies.
- [x] Extract a `rosterDetailRouteModel.ts` beside the route.
- [x] Keep `PATCH/DELETE /api/admin/roster/[id]` behavior and status codes unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
