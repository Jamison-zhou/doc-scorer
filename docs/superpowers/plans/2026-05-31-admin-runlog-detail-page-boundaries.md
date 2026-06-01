# Admin Runlog Detail Page Boundaries

## Goal

Move deterministic `/admin/runlogs/[id]` display helpers and reusable page sections out of the server page so the page keeps only auth, database queries, report mapping, and composition.

## Success Criteria

- [x] Add a failing pure unit test for token formatting, file-size formatting, full-time formatting, status labels/classes, metric rows, holistic theme counts, and trace serialization.
- [x] Extract `runlogDetailPageModel.ts` beside `page.tsx`.
- [x] Move breadcrumb, header/actions, metrics row, error banner, D0 holistic section, and status badge rendering into `RunlogDetailPageParts.tsx`.
- [x] Keep permission checks, database selects, trace limit, report groups/traces, run actions, links, and labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
