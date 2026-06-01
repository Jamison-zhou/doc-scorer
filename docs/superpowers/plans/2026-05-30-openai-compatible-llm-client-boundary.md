# OpenAI-Compatible LLM Client Boundary

## Goal

Move the OpenAI-compatible provider client out of `lib/platform/llm.ts` while keeping the public `MoonshotLLMClient` name and behavior compatible.

## Tasks

1. Add `lib/platform/llm/openaiCompatibleClient.ts`.
   - Move `MoonshotConfig`.
   - Move `MoonshotLLMClient`.
   - Reuse the already extracted HTTP, JSON repair, model compatibility, and vision-content helpers.

2. Update `lib/platform/llm.ts`.
   - Import `MoonshotLLMClient` for env/DB factories.
   - Re-export `MoonshotLLMClient` and `MoonshotConfig` for existing callers.
   - Remove the inline OpenAI-compatible client block.

3. Verify.
   - Run targeted LLM tests.
   - Run the full test suite.
   - Run the production build.
