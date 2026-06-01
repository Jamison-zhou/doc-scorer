# Admin Case Attach Solution API Boundary

## Goal

Move `POST /api/admin/cases/[id]/attach-solution` request validation, query args, small response bodies, and transaction payload construction into a pure route model while preserving permission checks, JSON parsing, and database writes in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for body validation, case query args, not-found/conflict bodies, create/update payloads, and success body.
- [x] Extract an `adminCaseAttachSolutionRouteModel.ts` beside the route.
- [x] Keep `POST /api/admin/cases/[id]/attach-solution` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
