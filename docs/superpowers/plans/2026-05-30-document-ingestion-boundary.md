# Document Ingestion Boundary Plan

## Goal

Extract the deterministic document-ingestion work from `lib/platform/detectionWorker.ts` into a focused module without changing scoring, prompts, detector behavior, database schema, or queue semantics.

## Scope

In scope:
- Read the uploaded file buffer from storage.
- Parse the buffer by filename.
- Sanitize `text` before it reaches any LLM call or `extracted_text`.
- Sanitize `textWithImageMarkers` when present.
- Preserve the existing redaction log format.
- Add focused unit tests for this boundary.
- Keep `processDetectionJob` responsible for job orchestration, DB status transitions, LLM binding, verification branching, pipeline execution, scoring, and persistence.

Out of scope:
- Detector changes.
- Prompt changes.
- Report format changes.
- Database schema changes.
- Moving uploaded-file DB lookup out of the worker.
- Design-preview or UI cleanup.

## Implementation Steps

1. Create `lib/platform/detection/documentIngestion.ts`.
   - Verify: module exposes one small ingestion function with minimal input types.

2. Add `lib/platform/detection/documentIngestion.test.ts`.
   - Verify: tests cover storage read, parse call, text sanitization, marker sanitization, logging, and error propagation.

3. Update `lib/platform/detectionWorker.ts`.
   - Verify: worker imports the ingestion function and no longer imports `parseDocument`, `sanitizeText`, or `totalRedacted`.

4. Update `lib/platform/detectionWorker.test.ts`.
   - Verify: worker tests mock the ingestion boundary instead of parser/sanitizer internals.

5. Run targeted and full verification.
   - Verify: document-ingestion tests pass, worker tests pass, `npm test` passes, and `npm run build` passes.

## Success Criteria

- `processDetectionJob` is smaller and its ingestion step is named at the domain boundary.
- Existing behavior remains unchanged for parsed text, multimodal marker text, and redaction logging.
- True DB tests remain gated by `RUN_DB_TESTS=1` as established in phase 1.
- No production code outside the ingestion boundary and worker is changed in this phase.

## Result

- Added `lib/platform/detection/documentIngestion.ts`.
- Added focused tests in `lib/platform/detection/documentIngestion.test.ts`.
- Updated `lib/platform/detectionWorker.ts` to call the ingestion boundary.
- Updated `lib/platform/detectionWorker.test.ts` to mock the ingestion boundary.
- Verified with targeted tests, full tests, and production build.
