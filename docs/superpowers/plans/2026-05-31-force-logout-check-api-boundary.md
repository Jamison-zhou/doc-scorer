# Force Logout Check API Boundary

## Goal

Move `GET /api/auth/force-logout-check` auth secret selection, JWT token options, token identity validation, and response bodies into a pure route model while preserving token decoding and force-logout lookup in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for secret selection, token options, identity validation, forced body, unauthorized body, missing-secret body, and success body.
- [x] Extract a `forceLogoutCheckRouteModel.ts` beside the route.
- [x] Keep `GET /api/auth/force-logout-check` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
