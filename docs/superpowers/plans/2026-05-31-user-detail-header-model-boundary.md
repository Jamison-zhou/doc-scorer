# User Detail Header Model Boundary

## Goal

Move deterministic `UserDetailHeader` rules into a pure model: role labels, contact fallback, full timestamp formatting, editable name/quota patch decisions, delete confirmation copy, and reset-password response parsing.

## Success Criteria

- [x] Add failing pure unit tests for role labels, contact/date formatting, name/quota patch decisions, delete confirmation copy, and reset-password parsing.
- [x] Extract a `userDetailHeaderModel.ts` beside `UserDetailHeader.tsx`.
- [x] Keep fetch calls, router refresh behavior, modal rendering, and existing UI labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
