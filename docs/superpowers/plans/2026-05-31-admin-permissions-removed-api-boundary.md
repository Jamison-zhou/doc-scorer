# Admin Permissions Removed API Boundary

## Goal

Move the removed `/api/admin/permissions` 410 response status and body into a pure route model while keeping the route as a small compatibility endpoint.

## Success Criteria

- [x] Add a failing pure unit test for the removed permissions response status and body.
- [x] Extract a `permissionsRouteModel.ts` beside the route.
- [x] Keep `GET` and `PATCH` response behavior unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
