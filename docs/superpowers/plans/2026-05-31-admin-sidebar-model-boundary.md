# Admin Sidebar Model Boundary

## Goal

Move deterministic `AdminSidebar` rules into a pure model: compact count formatting, active-link detection, permission filtering, async count normalization, and health-status display mapping.

## Success Criteria

- [x] Add failing pure unit tests for count formatting, active-link detection, permission filtering, count normalization, and health-status display mapping.
- [x] Extract an `adminSidebarModel.ts` beside `AdminSidebar.tsx`.
- [x] Keep SWR fetching, health polling, link rendering, SVG icons, and existing UI labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
