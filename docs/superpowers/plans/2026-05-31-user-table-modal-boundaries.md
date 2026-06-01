# User Table Modal Boundaries

## Goal

Split the `/admin/users` modal bundle into smaller modal components and move deterministic add-user/import-display rules into a pure model.

## Success Criteria

- [x] Add a failing pure unit test for role-based quota defaults, add-user payload validation/trimming, CSV file-size display, and import-error limiting.
- [x] Extract `userTableModalModel.ts` beside the existing user-table model.
- [x] Move the modal shell into `UserModalShell.tsx`.
- [x] Move add-user, CSV import, and reset-password modals into dedicated component files.
- [x] Keep the existing `UserTableModals.tsx` import surface intact.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
