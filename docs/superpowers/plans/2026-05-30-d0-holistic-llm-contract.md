# D0 Holistic Review LLM Contract Plan

## Goal

Move D0 holistic-review output validation and sanitization into a named LLM contract module, matching the extractor contract pattern.

## Scope

In scope:
- Add a D0 contract version.
- Add a D0 JSON schema object for the LLM call.
- Move existing D0 validation and sanitization into the contract module.
- Preserve the existing invalid-JSON error code.
- Preserve current lenient handling for non-standard theme titles and optional fields.
- Add focused contract tests.
- Add contract version to local trace context.

Out of scope:
- Prompt rewrite.
- D0 scoring formula changes.
- Theme-title hard enforcement.
- Prisma trace schema changes.
- Report UI changes.

## Implementation Steps

1. Add `lib/domain/llmContracts/d0HolisticReview.ts`.
   - Verify: exports version, JSON schema, parser.

2. Add `lib/domain/llmContracts/d0HolisticReview.test.ts`.
   - Verify: valid output passes, malformed output fails, existing sanitization rules are preserved.

3. Update `lib/domain/detectors/d0_holisticReview.ts`.
   - Verify: D0 delegates result parsing to the contract.

4. Run D0, pipeline, full tests, and build.
   - Verify: behavior remains stable.

## Success Criteria

- D0 output is validated at a named contract boundary.
- Existing D0 tests continue to pass.
- Extractor and D0 both carry explicit contract versions in local trace context.
- No prompt, detector, scoring, schema, or UI behavior changes.

## Result

- Added `lib/domain/llmContracts/d0HolisticReview.ts`.
- Added focused tests in `lib/domain/llmContracts/d0HolisticReview.test.ts`.
- Updated `lib/domain/detectors/d0_holisticReview.ts` to delegate result parsing to the contract.
- Updated D0 tests to assert contract schema and version propagation.
- Verified with D0/pipeline tests, full tests, and production build.
