# LLM Vision Gating Boundary

## Goal

Move the DB-config-driven vision support wrapper out of `lib/platform/llm.ts` while preserving `createLLMFromActiveConfig` behavior.

## Tasks

1. Add `lib/platform/llm/visionGating.ts`.
   - Export `VisionGatingClient`.
   - Keep call option injection behavior unchanged.

2. Add focused tests.
   - Verify `supportsVision` is exposed.
   - Verify each call receives the configured `supportsVision` value.
   - Verify existing call options are preserved.

3. Update `lib/platform/llm.ts`.
   - Import `VisionGatingClient`.
   - Remove the inline wrapper class.

4. Verify.
   - Run targeted vision-gating and LLM tests.
   - Run the full test suite.
   - Run the production build.
