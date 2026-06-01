# LLM HTTP Error Boundary

## Goal

Move HTTP retry classification and user-facing LLM error translation out of `lib/platform/llm.ts` without changing provider behavior.

## Tasks

1. Add `lib/platform/llm/httpErrors.ts`.
   - Export retryable HTTP statuses.
   - Export `NonRetryableHTTPError`.
   - Export `humanizeLLMError`.

2. Add focused tests.
   - Verify retryable/non-retryable status classification.
   - Verify `NonRetryableHTTPError` identity.
   - Verify the key translated error branches and long-body truncation.

3. Update `lib/platform/llm.ts`.
   - Import the extracted helpers.
   - Remove the inline HTTP error block.

4. Verify.
   - Run targeted LLM tests.
   - Run the full test suite.
   - Run the production build.
