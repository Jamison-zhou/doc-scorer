# Admin Users Import CSV Template Boundary

## Goal

Move `GET /api/admin/users/import-csv/template` CSV template content, UTF-8 BOM assembly, and download headers into a pure route model while preserving permission checks in the route handler.

## Success Criteria

- [x] Add failing pure unit tests for template body, BOM prefix, and download headers.
- [x] Extract an `importCsvTemplateRouteModel.ts` beside the route.
- [x] Keep `GET /api/admin/users/import-csv/template` behavior and response fields unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
