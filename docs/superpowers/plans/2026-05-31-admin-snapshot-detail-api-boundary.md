# Admin Snapshot Detail API Boundary

## Goal

Move `GET/DELETE /api/admin/snapshots/[id]` detail query args, delete args, not-found body, delete success body, and detail response serialization into a pure route model while preserving permission checks and database access in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for detail query args, delete args, not-found body, delete success body, and detail body serialization.
- [x] Extract a `snapshotDetailRouteModel.ts` beside the route.
- [x] Keep `GET/DELETE /api/admin/snapshots/[id]` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
