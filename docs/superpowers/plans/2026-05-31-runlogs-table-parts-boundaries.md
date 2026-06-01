# Runlogs Table Parts Boundaries

## Goal

Shrink the runlogs presentation bundle created by the previous slice and move deterministic stats-card display decisions into the model.

## Success Criteria

- [x] Add failing pure unit tests for stats latency rows and token-card loading/empty/ready states.
- [x] Implement `buildRunLogsLatencyRows` and `buildRunLogsTokenCardState`.
- [x] Move the stats panel and cards into `RunLogsStatsPanel.tsx`.
- [x] Move the data table, row, severity cells, status badges, and detail icon into `RunLogsDataTable.tsx`.
- [x] Keep the existing `RunLogsTableParts.tsx` import surface intact.
- [x] Keep labels, links, table columns, stats cards, filter bar, pagination buttons, and footnote text unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
