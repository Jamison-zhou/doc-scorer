# Case Detail Boundaries

## Goal

Reduce `components/admin/CaseDetail.tsx` by moving shared data contracts, pure display logic, read-only subviews, and the edit modal into focused modules.

## Tasks

1. Add shared case-detail types.
   - Outcome union.
   - Simple user.
   - Full case detail payload.
   - Edit modal fields.

2. Add case-detail view-model helpers.
   - Relative time formatting with injectable clock.
   - Outcome label/color metadata.
   - Dirty-state calculation for the review form.

3. Add focused tests.
   - Relative time covers minute/hour/day/month buckets.
   - Dirty-state calculation covers outcome, note, and module changes.
   - Outcome metadata covers all allowed outcomes.

4. Update `CaseDetail.tsx`.
   - Import shared types/helpers.
   - Remove duplicated inline pure logic.

5. Split UI boundaries.
   - Move archived banner, outcome chip, owner picker, run summary, severity pill, and solution view into a read-only subview module.
   - Move edit metadata modal into its own component.

6. Verify.
   - Run targeted helper tests.
   - Run full tests and production build.
