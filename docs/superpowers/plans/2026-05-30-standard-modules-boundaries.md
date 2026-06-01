# Standard Modules Boundaries

## Goal

Reduce `components/admin/StandardModulesPanel.tsx` by moving shared contracts, pure display/sorting logic, table subviews, and the detail drawer into focused modules.

## Tasks

1. Add shared standard-module types.
   - Pattern status.
   - Published module row.
   - Pattern candidate row.
   - List responses, panel props, tab key, drawer state, and sort key.

2. Add standard-module view-model helpers.
   - Status labels and tag classes.
   - Relative time formatting with injectable clock.
   - Low-usage detection with injectable clock.
   - Active/pending counts.
   - Module sorting.

3. Add focused tests.
   - Relative time covers minute/hour/day/month buckets.
   - Low-usage detection covers usage count, never-used, recent-used, and stale-used cases.
   - Module sorting covers usage and promoted time in both directions.
   - Count helpers cover active modules and pending candidates.

4. Update `StandardModulesPanel.tsx`.
   - Import shared types/helpers.
   - Keep exported type compatibility for the server page.
   - Remove duplicated inline pure logic.

5. Split UI boundaries.
   - Move modules table into `ModulesTable.tsx`.
   - Move candidates table and status chip into `CandidatesTable.tsx`.
   - Move markdown detail drawer into `StandardModuleDetailDrawer.tsx`.

6. Verify.
   - Run targeted helper tests.
   - Run full tests and production build.
