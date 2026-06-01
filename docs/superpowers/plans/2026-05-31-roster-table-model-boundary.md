# Roster Table Model Boundary

## Goal

Move deterministic `RosterTable` rules into a pure model: search normalization, department aggregation, status/department/search filtering, KPI counts, pagination, KPI card data, and batch-paste row parsing.

## Success Criteria

- [x] Add failing pure unit tests for department aggregation, filters, counts/KPIs, pagination, and batch parsing.
- [x] Extract a `rosterTableModel.ts` beside `RosterTable.tsx`.
- [x] Keep `RosterTable` SWR behavior, modal behavior, and rendered labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
