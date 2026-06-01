# Admin User Detail Page Boundaries

## Goal

Move deterministic `/admin/users/[id]` KPI, score-trend, status, issue-count, elapsed-time, upload-size, and reusable page-section rendering out of the server page so the page keeps only auth, database queries, and composition.

## Success Criteria

- [x] Add a failing pure unit test for KPI rows, score-trend ordering, status labels/classes, issue-count visibility, elapsed time, upload size, and relative date formatting.
- [x] Extract `userDetailPageModel.ts` beside `page.tsx`.
- [x] Move repeated dashboard/table/file-list rendering into `UserDetailPageParts.tsx`.
- [x] Keep permission checks, database selects, links, labels, empty states, and existing query limits unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
