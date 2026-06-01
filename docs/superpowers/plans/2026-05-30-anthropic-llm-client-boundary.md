# Anthropic LLM Client Boundary

## Goal

Move the Anthropic Messages API client out of `lib/platform/llm.ts` while keeping the public `AnthropicLLMClient` entry compatible.

## Tasks

1. Add `lib/platform/llm/anthropicClient.ts`.
   - Move `AnthropicConfig`.
   - Move `AnthropicLLMClient`.
   - Reuse extracted HTTP, JSON repair, model timeout, and vision-content helpers.

2. Update `lib/platform/llm.ts`.
   - Import `AnthropicLLMClient` for DB factory routing.
   - Re-export `AnthropicLLMClient` and `AnthropicConfig`.
   - Remove the inline Anthropic client block.

3. Verify.
   - Run targeted LLM tests.
   - Run the full test suite.
   - Run the production build.
