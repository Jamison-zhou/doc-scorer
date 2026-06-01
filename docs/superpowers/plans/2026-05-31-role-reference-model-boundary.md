# Role Reference Model Boundary

## Goal

Move deterministic `/admin/role-reference` rules into a pure model: active role order, role labels, permission labels, short permission keys, permission-set construction, and admin override checks.

## Success Criteria

- [x] Add failing pure unit tests for role order/labels, permission labels, short keys, permission-set construction, and permission checks.
- [x] Extract a `roleReferenceModel.ts` beside `page.tsx`.
- [x] Keep route permission guard, redirect behavior, table rendering, and existing UI labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
