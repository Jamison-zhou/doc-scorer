# Health API Boundary

## Goal

Move `/api/health` status and response-body decisions into a pure route model while preserving DB ping and queue snapshot collection in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for health status, LLM config detection, full body mapping, and HEAD status mapping.
- [x] Extract a `healthRouteModel.ts` beside the route.
- [x] Keep `GET` and `HEAD` status behavior unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
