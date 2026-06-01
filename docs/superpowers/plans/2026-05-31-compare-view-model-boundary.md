# Compare View Model Boundary

## Goal

Move deterministic `CompareView` rules into a pure model: tagged issue diff construction, D0 holistic diff construction, holistic item counting, holistic-mode detection, compare-row filtering/counting/sorting, and compact date formatting.

## Success Criteria

- [x] Add failing pure unit tests for issue diff tags, holistic diff tags, holistic-mode detection, row filtering/counting/sorting, and date formatting.
- [x] Extract a `compareViewModel.ts` beside `CompareView.tsx`.
- [x] Keep `CompareView` rendered labels and interaction behavior unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
