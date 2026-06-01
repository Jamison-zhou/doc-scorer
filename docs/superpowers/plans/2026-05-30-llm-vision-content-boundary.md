# LLM Vision Content Boundary

## Goal

Move provider-specific text/image message content construction out of `lib/platform/llm.ts`.

## Tasks

1. Add `lib/platform/llm/visionContent.ts`.
   - Build OpenAI-compatible user content.
   - Build Anthropic user content.
   - Preserve the existing skip-image warning behavior.

2. Add focused tests.
   - Verify text-only fallback when vision is disabled.
   - Verify image blocks for OpenAI-compatible requests.
   - Verify image blocks for Anthropic requests.
   - Verify skip-image warning.

3. Update `lib/platform/llm.ts`.
   - Use the new builders in `MoonshotLLMClient`.
   - Use the new builders in `AnthropicLLMClient`.

4. Verify.
   - Run targeted vision-content and LLM tests.
   - Run the full test suite.
   - Run the production build.
