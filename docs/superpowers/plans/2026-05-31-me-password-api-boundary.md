# Me Password API Boundary

## Goal

Move the password-change route's small validation, response-body, and update-payload decisions into a pure route model without changing auth, bcrypt, or database behavior.

## Success Criteria

- [x] Add failing pure unit tests for password body parsing, small error/success bodies, same-password guard, and update payload.
- [x] Extract a `passwordRouteModel.ts` beside the route.
- [x] Keep `POST /api/me/password` behavior and status codes unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
