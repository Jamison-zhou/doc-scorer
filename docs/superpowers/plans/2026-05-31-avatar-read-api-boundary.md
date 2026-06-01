# Avatar Read API Boundary

## Goal

Move `GET /api/avatar/[userId]` unauthorized/forbidden/not-found/read-failed bodies, access decision, and image response headers into a pure route model while preserving session lookup, avatar storage lookup, and file reads in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for unauthorized/not-found/read-failed bodies, access decisions, and image response headers.
- [x] Extract an `avatarReadRouteModel.ts` beside the route.
- [x] Keep `GET /api/avatar/[userId]` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
