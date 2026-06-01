# Command Palette Model Boundary

## Goal

Move deterministic `CommandPalette` rules into a pure model: admin search URL construction, platform shortcut detection, stable result grouping, bounded active-index navigation, and active target lookup.

## Success Criteria

- [x] Add failing pure unit tests for search URLs, shortcut detection, result grouping, index navigation, and active target lookup.
- [x] Extract a `commandPaletteModel.ts` beside `CommandPalette.tsx`.
- [x] Keep modal state, focus restoration, fetch debounce, keyboard behavior, and rendered labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
