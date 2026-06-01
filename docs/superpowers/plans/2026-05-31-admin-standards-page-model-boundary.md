# Admin Standards Page Model Boundary

## Goal

Move deterministic `/admin/standards` display rules into a pure model: coverage-rate calculation, module sorting, reuse-count fallback, reviewer fallback, and pending-overflow visibility.

## Success Criteria

- [x] Add failing pure unit tests for coverage rate, module sorting, reuse count fallback, reviewer fallback, and pending-overflow visibility.
- [x] Extract a `standardsPageModel.ts` beside `page.tsx`.
- [x] Keep auth/permission guards, database queries, links, table rendering, and existing UI labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
