# Breakdown View Model Boundary

## Goal

Move deterministic `BreakdownView` rules into a pure model: generation request selection, generation response parsing, generated-at display formatting, and Markdown/HTML clipboard rendering.

## Success Criteria

- [x] Add failing pure unit tests for request selection, response parsing, timestamp formatting, Markdown rendering, and escaped HTML rendering.
- [x] Extract a `breakdownViewModel.ts` beside `BreakdownView.tsx`.
- [x] Keep React state, confirmation prompts, clipboard side effects, fetch calls, and existing UI labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
