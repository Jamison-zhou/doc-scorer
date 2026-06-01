# Report Markdown Boundary Plan

## Goal

Start report-page simplification by extracting the pure "copy all as Markdown" formatter from the large `ReportView` component.

## Scope

In scope:
- Move Markdown generation into a small pure helper.
- Add focused tests for the generated content.
- Keep the current UI, layout, button behavior, and copy flow unchanged.

Out of scope:
- Visual redesign.
- Component layout split.
- Report JSON schema migration.
- Verification report changes.

## Implementation Steps

1. Add `app/detect/[id]/reportMarkdown.ts`.
   - Verify: helper has no React/browser dependency.

2. Add `app/detect/[id]/reportMarkdown.test.ts`.
   - Verify: title, file metadata, counts, global issues, grouped issues, evidence, and suggestions render.

3. Update `app/detect/[id]/ReportView.tsx`.
   - Verify: `copyAllAsMarkdown` delegates to the helper.

4. Run targeted tests, full tests, and build.
   - Verify: behavior stays stable.

## Success Criteria

- `ReportView.tsx` is smaller.
- Markdown formatting is independently testable.
- No user-facing UI behavior changes.

## Result

- Added `app/detect/[id]/reportMarkdown.ts`.
- Added focused tests in `app/detect/[id]/reportMarkdown.test.ts`.
- Updated `app/detect/[id]/ReportView.tsx` to delegate Markdown generation to the helper.
- Verified with targeted tests, full tests, and production build.
