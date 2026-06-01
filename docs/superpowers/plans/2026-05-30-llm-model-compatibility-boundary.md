# LLM Model Compatibility Boundary Plan

## Goal

Move model-specific request adjustments out of `lib/platform/llm.ts` into a focused helper module.

## Scope

In scope:
- Extract Kimi K2.x temperature override logic.
- Extract timeout pass-through helper.
- Extract thinking-disable body decision.
- Add focused tests for model-specific behavior.
- Keep provider request behavior unchanged.

Out of scope:
- Provider class split.
- Retry policy changes.
- Admin LLM config changes.
- Model registry redesign.

## Implementation Steps

1. Add `lib/platform/llm/modelCompatibility.ts`.
   - Verify: pure helpers have no provider/fetch dependency.

2. Add `lib/platform/llm/modelCompatibility.test.ts`.
   - Verify: Kimi K2.x forces temperature `0.6`, non-K2 preserves requested temperature, timeout is preserved, and thinking disable is model-scoped.

3. Update `lib/platform/llm.ts`.
   - Verify: Moonshot and Anthropic clients call the helper module.

4. Run LLM targeted tests, full tests, and build.
   - Verify: request behavior stays stable.

## Success Criteria

- `llm.ts` is smaller.
- Model-specific compatibility logic is independently testable.
- No provider behavior changes.

## Result

- Added `lib/platform/llm/modelCompatibility.ts`.
- Added focused tests in `lib/platform/llm/modelCompatibility.test.ts`.
- Updated `lib/platform/llm.ts` to use the model compatibility helpers.
- Verified with LLM targeted tests, full tests, and production build.
