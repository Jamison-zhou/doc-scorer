# Help Page Boundaries

## Goal

Move deterministic `/help` table-of-contents, screenshot metadata, top-nav quota mapping, and reusable article primitives out of the server page so the page keeps only authentication, data loading, and article structure.

## Success Criteria

- [x] Add a failing pure unit test for help nav order, anchor generation, section numbering, screenshot metadata, and quota mapping.
- [x] Extract `helpPageModel.ts` beside `page.tsx`.
- [x] Move repeated article primitives into `helpPageParts.tsx`.
- [x] Keep the help article copy, route guard, quota lookup, avatar lookup, and existing links unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
