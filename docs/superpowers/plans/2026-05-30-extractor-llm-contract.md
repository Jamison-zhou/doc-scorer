# Extractor LLM Contract Plan

## Goal

Introduce the first explicit LLM contract around the requirement extractor without changing prompts, scoring, database schema, or downstream report shape.

## Scope

In scope:
- Add an extractor contract version.
- Add a JSON schema object for the LLM call.
- Validate extractor JSON with Zod before downstream normalization.
- Keep existing normalization behavior for valid but loose fields.
- Add focused contract tests.
- Add trace context metadata for the contract version where the local LLM interface can carry it.

Out of scope:
- Prompt rewrite.
- D0 holistic-review contract.
- Prisma migration for trace metadata.
- Retry/fallback policy changes.
- Report schema versioning.

## Implementation Steps

1. Add `lib/domain/llmContracts/extractor.ts`.
   - Verify: the module exports a version, JSON schema, and parser.

2. Add `lib/domain/llmContracts/extractor.test.ts`.
   - Verify: valid loose JSON normalizes, invalid platform values are filtered, and missing/empty requirements fail.

3. Update `lib/domain/extractor.ts`.
   - Verify: extractor delegates validation/normalization to the contract module.

4. Extend local trace context type.
   - Verify: extractor includes contract version in `traceContext` without changing DB writes.

5. Run extractor and pipeline tests, then full tests and build.
   - Verify: existing behavior stays stable.

## Success Criteria

- Extractor JSON is validated at a named contract boundary.
- Downstream aggregation no longer receives unvalidated extractor JSON.
- Existing extractor behavior is preserved for valid inputs.
- No schema, prompt, detector, or scoring behavior changes.

## Result

- Added `lib/domain/llmContracts/extractor.ts`.
- Added focused tests in `lib/domain/llmContracts/extractor.test.ts`.
- Updated `lib/domain/extractor.ts` to call the named contract boundary.
- Extended local `LLMTraceContext` with optional `contractVersion`.
- Verified with extractor/pipeline tests, full tests, and production build.
