# Runlogs Table Model Boundary

## Goal

Move deterministic `RunLogsTable` display helpers into a pure model: date/duration/token formatting, query-state construction, status badge metadata, grade tag classes, and 30-day token usage summaries.

## Success Criteria

- [x] Add failing pure unit tests for formatting, query state, status metadata, grade classes, and token usage aggregation.
- [x] Extract a `runLogsTableModel.ts` beside `RunLogsTable.tsx`.
- [x] Keep `RunLogsTable` SWR behavior and rendered labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
