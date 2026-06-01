# Auth Departments API Boundary

## Goal

Move `GET /api/auth/departments` client IP parsing, rate-limit key/response, roster query args, no-store headers, and departments response mapping into a pure route model while preserving rate-limit execution and database access in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for client IP parsing, rate-limit key/body/headers, query args, no-store headers, and departments body mapping.
- [x] Extract a `departmentsRouteModel.ts` beside the route.
- [x] Keep `GET /api/auth/departments` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
