# Me Onboard API Boundary

## Goal

Move `POST /api/me/onboard` user-id extraction, unauthorized response, update payload, and success body into a pure route model while preserving auth and database writes in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for user-id extraction, unauthorized response, update payload, and success body.
- [x] Extract a `meOnboardRouteModel.ts` beside the route.
- [x] Keep `POST /api/me/onboard` behavior unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
