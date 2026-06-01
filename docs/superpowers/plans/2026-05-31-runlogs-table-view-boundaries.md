# Runlogs Table View Boundaries

## Goal

Move `/admin/runlogs` table presentation out of the state/data coordinator and add pure model coverage for status chips and pagination metadata.

## Success Criteria

- [x] Add failing pure unit tests for fixed status-chip ordering and table-footer pagination state.
- [x] Add `buildRunLogsStatusChips` and `buildRunLogsPagination` to `runLogsTableModel.ts`.
- [x] Extract shared runlog table data types into `runLogsTableTypes.ts`.
- [x] Move page head, stats panel, filter bar, data table, row rendering, badges, and footnote into `RunLogsTableParts.tsx`.
- [x] Keep `/admin/runlogs` SWR endpoints, debounce behavior, initial SSR list fallback, export URL, filters, pagination controls, labels, and row links unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
