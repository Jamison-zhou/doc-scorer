# Admin Usage Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `app/admin/usage/page.tsx` by extracting usage-stat loading, pure aggregation helpers, and focused dashboard components while preserving anonymous team-level reporting.

**Architecture:** Keep auth/permission checks and page composition in `page.tsx`. Move database aggregation to `usageData.ts`, deterministic calculations and labels to `usageModel.ts`, and rendering to focused server components. Keep `TokenTrendChartClient.tsx` as the existing client-only SVG chart.

**Tech Stack:** Next.js App Router server components, Prisma, Vitest, existing CSS utility classes.

---

### Task 1: Usage Model Helpers And Tests

**Files:**
- Create: `app/admin/usage/usageTypes.ts`
- Create: `app/admin/usage/usageModel.ts`
- Create: `app/admin/usage/usageModel.test.ts`

- [x] **Step 1: Add target tests**

Cover:

```ts
expect(formatUsageNumber(null)).toBe("0");
expect(formatUsageNumber(undefined)).toBe("0");
expect(formatUsageNumber(12345n)).toBe("12,345");
expect(getUsageBucketMax({ bucket0: 0, bucket1to5: 0, bucket5plus: 0 })).toBe(1);
expect(getUsageBucketMax({ bucket0: 3, bucket1to5: 9, bucket5plus: 5 })).toBe(9);
expect(calculateDailyOutputShare([])).toBe(30);
expect(calculateDailyOutputShare([{ day: "05-01", tIn: 20, tOut: 10 }])).toBe(33);
expect(buildUsageBuckets(10, [{ user_id: "a", cnt: 1n }, { user_id: "b", cnt: 5n }, { user_id: "c", cnt: 6n }])).toEqual({ bucket0: 7, bucket1to5: 2, bucket5plus: 1 });
expect(calculateAverageRuns(2, 5)).toBe(3);
expect(calculateAverageTokens(2, 100n, 50n)).toBe(75);
expect(mapDailyTokenRows([{ day: "05-01", t_in: 10n, t_out: 3n }])).toEqual([{ day: "05-01", tIn: 10, tOut: 3 }]);
expect(getStageMeta("extract")).toEqual({ name: "提取需求点", hint: "把文档里的需求条目一条条抠出来" });
expect(getStageMeta("unknown")).toEqual({ name: "unknown", hint: "" });
```

- [x] **Step 2: Run target test and confirm it fails**

Run: `npm test -- app/admin/usage/usageModel.test.ts`

Expected: fail because `usageModel` and `usageTypes` do not exist.

- [x] **Step 3: Create types and model module**

Export:
- `UsageTokenAggregate`
- `UsageStageAggregate`
- `UsageDailyTokenPoint`
- `UsageUserRunCount`
- `UsageBuckets`
- `UsageStats`
- `STAGE_META`
- `formatUsageNumber`
- `getUsageBucketMax`
- `calculateDailyOutputShare`
- `buildUsageBuckets`
- `calculateAverageRuns`
- `calculateAverageTokens`
- `mapDailyTokenRows`
- `getStageMeta`

- [x] **Step 4: Run target test**

Run: `npm test -- app/admin/usage/usageModel.test.ts`

Expected: pass.

### Task 2: Data Loader Boundary

**Files:**
- Create: `app/admin/usage/usageData.ts`
- Modify: `app/admin/usage/page.tsx`

- [x] **Step 1: Move Prisma aggregation into `loadUsageStats`**

Move the current `loadStats` logic into `usageData.ts`. It should use the model helpers for:
- average runs
- average token use
- bucket distribution
- daily token row conversion

- [x] **Step 2: Wire page data loading**

Update `page.tsx` to import `loadUsageStats` and remove inline database aggregation code.

### Task 3: Usage Dashboard Components

**Files:**
- Create: `app/admin/usage/UsageKpiStrip.tsx`
- Create: `app/admin/usage/UsageTokenTrendCard.tsx`
- Create: `app/admin/usage/UsageStageTable.tsx`
- Create: `app/admin/usage/UsageTeamCards.tsx`
- Modify: `app/admin/usage/page.tsx`

- [x] **Step 1: Extract KPI strip**

Move the three 30-day KPI cards into `UsageKpiStrip.tsx`. It receives `stats: UsageStats`.

- [x] **Step 2: Extract trend card**

Move the trend-card wrapper and legend into `UsageTokenTrendCard.tsx`. It receives `points: UsageDailyTokenPoint[]` and renders `TokenTrendChartClient`.

- [x] **Step 3: Extract stage table**

Move the stage statistics table into `UsageStageTable.tsx`. It receives `stages: UsageStageAggregate[]`.

- [x] **Step 4: Extract anonymous team cards**

Move `StatRow`, `HBar`, and the three team aggregation cards into `UsageTeamCards.tsx`. It receives `stats: UsageStats`.

- [x] **Step 5: Simplify page composition**

`page.tsx` should keep only:
- auth
- permission redirect
- `loadUsageStats()`
- page heading
- the four extracted dashboard components

### Task 4: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [x] **Step 1: Run target test**

Run: `npm test -- app/admin/usage/usageModel.test.ts`

Expected: pass.

- [x] **Step 2: Run full tests**

Run: `npm test`

Expected: pass with the known skipped true-DB suites.

- [x] **Step 3: Run production build**

Run: `npm run build`

Expected: pass; known warnings may remain (`pg-native`, `app/layout.tsx` custom font, Prisma static-generation warning).

- [x] **Step 4: Run whitespace check**

Run: `git diff --check`

Expected: exit code 0. LF/CRLF warnings are acceptable on this Windows workspace.

- [x] **Step 5: Update progress notes**

Add Phase 5j to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `app/admin/usage/page.tsx`.

No commit: the user explicitly requested no commit in this thread.
