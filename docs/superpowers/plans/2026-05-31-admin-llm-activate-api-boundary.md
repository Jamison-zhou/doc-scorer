# Admin LLM Activate API Boundary

## Goal

Move `POST /api/admin/llm/[id]/activate` lookup args, deactivate-all args, activate-current args, updated-by fallback, not-found body, and success body into a pure route model while preserving permission checks and transaction execution in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for lookup args, deactivate args, activate args, updated-by fallback, not-found body, and success body.
- [x] Extract an `llmActivateRouteModel.ts` beside the route.
- [x] Keep `POST /api/admin/llm/[id]/activate` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
