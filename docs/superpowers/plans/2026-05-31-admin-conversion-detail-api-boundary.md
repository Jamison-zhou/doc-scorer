# Admin Conversion Detail API Boundary

## Goal

Move `GET /api/admin/conversions/[id]` query selection, not-found body, date serialization, run/file flattening, and response-body mapping into a pure route model while preserving permission checks and database access in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for select query args, not-found body, full row serialization, nullable run/file/completed fields, and detail response body.
- [x] Extract a `conversionDetailRouteModel.ts` beside the route.
- [x] Keep `GET /api/admin/conversions/[id]` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
