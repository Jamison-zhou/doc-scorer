# Me API Boundary

## Goal

Move `GET /api/me` response shaping into a pure route model while preserving auth, quota lookup, and database access in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for unauthorized/not-found bodies, pattern trend mapping, finite quota response, and unlimited quota response.
- [x] Extract a `meRouteModel.ts` beside the route.
- [x] Keep `GET /api/me` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
