# Admin Reset Password API Boundary

## Goal

Move `POST /api/admin/users/[id]/reset-password` self-guard response, target-user query args, update payload, not-found body, and success body into a pure route model while preserving permission checks, password hashing, force-logout, and database writes in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for self-guard, target query args, not-found body, update payload, and success body.
- [x] Extract a `resetPasswordRouteModel.ts` beside the route.
- [x] Keep `POST /api/admin/users/[id]/reset-password` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
