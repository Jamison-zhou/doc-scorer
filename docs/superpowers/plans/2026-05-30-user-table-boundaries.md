# User Table Boundaries

## Goal

Reduce `components/admin/UserTable.tsx` by moving reusable user-table types and pure view-model logic into focused modules before splitting the modal and row UI.

## Tasks

1. Add user table shared types.
   - Role union.
   - User row.
   - SWR response and props.
   - Import result.

2. Add user table view-model helpers.
   - Count users by role/status.
   - Filter users by role/status/query.
   - Normalize legacy roles for the role selector.
   - Format relative timestamps.

3. Add focused tests.
   - Counts include active/disabled and legacy/current roles.
   - Filtering covers role, status, name, and email.
   - Legacy roles normalize to PM for the selector.
   - Relative time formatting is stable with an injected clock.

4. Update `UserTable.tsx`.
   - Import shared types/helpers.
   - Remove duplicated inline pure logic.
   - Move row rendering into `UserTableRow.tsx`.
   - Move SVG icon set into `UserTableIcons.tsx`.
   - Move add-user, CSV import, and reset-password modals into `UserTableModals.tsx`.

5. Verify.
   - Run targeted helper tests.
   - Run full tests and production build.
