# Case List Model Boundary

## Goal

Move deterministic `CaseList` rules into a pure model: URL filter parsing, browser/API query-string construction, initial payload reuse detection, API row mapping, KPI card data, outcome labels, and tag classes.

## Success Criteria

- [x] Add failing pure unit tests for filters, query strings, initial detection, row mapping, KPI data, and outcome display metadata.
- [x] Extract a `caseListModel.ts` beside `CaseList.tsx`.
- [x] Keep `CaseList` SWR behavior and rendered labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
