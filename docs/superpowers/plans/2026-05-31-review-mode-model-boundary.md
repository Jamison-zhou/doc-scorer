# Review Mode Model Boundary

## Goal

Move deterministic `ReviewMode` display and decision rules into a pure model: outcome options, issue-count chips, PATCH body construction, and keyboard action mapping.

## Success Criteria

- [x] Add failing pure unit tests for outcome options, issue chips, PATCH body construction, and keyboard action mapping.
- [x] Extract a `reviewModeModel.ts` beside `ReviewMode.tsx`.
- [x] Keep queue loading, save/skip navigation, modal rendering, and existing UI labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
