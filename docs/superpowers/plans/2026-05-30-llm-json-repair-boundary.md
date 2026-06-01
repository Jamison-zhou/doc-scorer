# LLM JSON Repair Boundary Plan

## Goal

Reduce `lib/platform/llm.ts` by moving the pure JSON repair helper into a dedicated module while preserving the existing public export and client behavior.

## Scope

In scope:
- Add a pure `jsonRepair` helper module.
- Add focused tests for Markdown fence stripping and embedded quote repair.
- Re-export `tryRepairJson` from `llm.ts` for compatibility.
- Keep Moonshot and Anthropic client behavior unchanged.

Out of scope:
- Provider client split.
- LLM error-message refactor.
- Retry policy changes.
- Prompt or contract changes.

## Implementation Steps

1. Add `lib/platform/llm/jsonRepair.ts`.
   - Verify: it has no provider/config dependencies.

2. Add `lib/platform/llm/jsonRepair.test.ts`.
   - Verify: existing repair scenarios pass independently.

3. Update `lib/platform/llm.ts`.
   - Verify: imports and re-exports `tryRepairJson`; provider code still uses it.

4. Run targeted LLM tests, full tests, and build.
   - Verify: behavior stays stable.

## Success Criteria

- `llm.ts` is smaller.
- JSON repair is independently testable.
- Existing imports from `./llm` keep working.

## Result

- Added `lib/platform/llm/jsonRepair.ts`.
- Added focused tests in `lib/platform/llm/jsonRepair.test.ts`.
- Updated `lib/platform/llm.ts` to import and re-export `tryRepairJson`.
- Verified with LLM targeted tests, full tests, and production build.
