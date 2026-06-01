# Run Actions Boundaries

## Goal

Reduce `components/admin/RunActions.tsx` by moving shared contracts, pure action/view helpers, and the preview/diff modals into focused modules.

## Tasks

1. Add shared run-action types.
   - Busy state.
   - Diff response.
   - Conversion response.
   - Preview mode.
   - RunActions props.

2. Add run-action view-model helpers.
   - Conversion button visibility.
   - Content-Disposition filename parsing.
   - Preview modal title/status metadata.
   - Delta metric sign/color metadata.

3. Add focused tests.
   - Conversion visibility covers completed/permission/zero-issue cases.
   - Filename parsing covers RFC 5987 and fallback.
   - Preview metadata covers loading/pdf/docx/error modes.
   - Delta metadata covers positive, negative, zero, and high-severity positive changes.

4. Update `RunActions.tsx`.
   - Import shared types/helpers.
   - Remove duplicated inline pure logic.

5. Split UI boundaries.
   - Move original-document preview modal into `RunPreviewModal.tsx`.
   - Move diff modal and diff rendering helpers into `RunDiffModal.tsx`.

6. Verify.
   - Run targeted helper tests.
   - Run full tests and production build.
