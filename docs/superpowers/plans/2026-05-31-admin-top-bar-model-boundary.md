# Admin Top Bar Model Boundary

## Goal

Move deterministic `AdminTopBar` display rules into a pure model: path-derived section labels, avatar fallback text, range pill constants, active range selection, and the global-search hint.

## Success Criteria

- [x] Add failing pure unit tests for section labels, avatar fallback text, range pills, active range selection, and search hint copy.
- [x] Extract an `adminTopBarModel.ts` beside `AdminTopBar.tsx`.
- [x] Keep dropdown behavior, command-palette event dispatch, sign-out callback, and existing UI labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
