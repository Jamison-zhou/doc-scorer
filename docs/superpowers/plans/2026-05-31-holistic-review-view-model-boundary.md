# Holistic Review View Model Boundary

## Goal

Move deterministic `HolisticReviewView` rules into a pure model: issue counts, official-section audited-clean detection, severity metadata, filtered item selection, item-count labels, rich-text segmentation, paragraph splitting, and clipboard Markdown/HTML rendering.

## Success Criteria

- [x] Add failing pure unit tests for counts, official-section hints, filtering, severity metadata, text splitting, and clipboard renderers.
- [x] Extract a `holisticReviewViewModel.ts` beside `HolisticReviewView.tsx`.
- [x] Keep `HolisticReviewView` copy behavior and rendered labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
