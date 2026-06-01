# LLM Config Form Model Boundary

## Goal

Move deterministic `LLMConfigForm` rules into a pure model: provider presets, initial form state, preset switching, effective provider/model hint derivation, validation, and save request construction.

## Success Criteria

- [x] Add failing pure unit tests for provider presets, initial state, preset switching, provider/hint derivation, create validation/payload, and edit payload construction.
- [x] Extract a `llmConfigFormModel.ts` beside `LLMConfigForm.tsx`.
- [x] Keep modal rendering, keyboard shortcuts, fetch side effects, save/close callbacks, and existing UI labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
