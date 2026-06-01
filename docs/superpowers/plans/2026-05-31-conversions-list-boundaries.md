# Conversions List Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `app/admin/conversions/page.tsx` by extracting conversion-list paging/status helpers, data loading, table rendering, empty state, and pagination controls.

**Architecture:** Keep auth/permission checks and page shell in `page.tsx`. Move deterministic paging/status/date logic into `conversionListModel.ts` with tests, Prisma list loading into `conversionListData.ts`, and rendering into focused server components. Do not change conversion creation or detail behavior in this phase.

**Tech Stack:** Next.js App Router server components, Prisma, Vitest, existing admin CSS classes.

---

### Task 1: Conversion List Model Helpers And Tests

**Files:**
- Create: `app/admin/conversions/conversionListTypes.ts`
- Create: `app/admin/conversions/conversionListModel.ts`
- Create: `app/admin/conversions/conversionListModel.test.ts`

- [x] **Step 1: Add target tests**

Cover:

```ts
expect(parseConversionPage(undefined)).toBe(1);
expect(parseConversionPage("0")).toBe(1);
expect(parseConversionPage("bad")).toBe(1);
expect(parseConversionPage("3")).toBe(3);
expect(getConversionSkip(3, 20)).toBe(40);
expect(getTotalConversionPages(0, 20)).toBe(1);
expect(getTotalConversionPages(41, 20)).toBe(3);
expect(getConversionPageHref(1)).toBe("/admin/conversions");
expect(getConversionPageHref(2)).toBe("/admin/conversions?page=2");
expect(getConversionElapsedSeconds(new Date("2026-05-31T00:00:00Z"), new Date("2026-05-31T00:01:30Z"))).toBe(90);
expect(getConversionElapsedSeconds(new Date("2026-05-31T00:00:00Z"), null)).toBeNull();
expect(formatConversionDate(new Date("2026-05-31T01:02:00"))).toBe("2026-05-31 01:02");
expect(getConversionStatusMeta("completed").label).toBe("✓ 已完成");
expect(getConversionStatusMeta("unknown").label).toBe("⏳ 进行中");
```

- [x] **Step 2: Run target test and confirm it fails**

Run: `npm test -- app/admin/conversions/conversionListModel.test.ts`

Expected: fail because model modules do not exist.

- [x] **Step 3: Create types and model module**

Export:
- `CONVERSION_LIST_PAGE_SIZE`
- `ConversionListItem`
- `ConversionListResult`
- `ConversionStatusMeta`
- `parseConversionPage`
- `getConversionSkip`
- `getTotalConversionPages`
- `getConversionPageHref`
- `getConversionElapsedSeconds`
- `formatConversionDate`
- `getConversionStatusMeta`

- [x] **Step 4: Run target test**

Run: `npm test -- app/admin/conversions/conversionListModel.test.ts`

Expected: pass.

### Task 2: Data Loader Boundary

**Files:**
- Create: `app/admin/conversions/conversionListData.ts`
- Modify: `app/admin/conversions/page.tsx`

- [x] **Step 1: Move Prisma list loading**

Create `loadConversionList(page: number): Promise<ConversionListResult>`. It should use:
- `CONVERSION_LIST_PAGE_SIZE`
- `getConversionSkip`
- `getTotalConversionPages`

- [x] **Step 2: Wire page data loading**

Update `page.tsx` to parse the page, call `loadConversionList(page)`, and remove inline `db.requirementConversion` calls.

### Task 3: List Rendering Components

**Files:**
- Create: `app/admin/conversions/ConversionListEmptyState.tsx`
- Create: `app/admin/conversions/ConversionListTable.tsx`
- Create: `app/admin/conversions/ConversionPagination.tsx`
- Modify: `app/admin/conversions/page.tsx`

- [x] **Step 1: Extract empty state**

Move the no-record guidance block into `ConversionListEmptyState.tsx`.

- [x] **Step 2: Extract table**

Move `Th`, `Td`, status badge, row rendering, date formatting, and elapsed formatting into `ConversionListTable.tsx`. It receives `items: ConversionListItem[]`.

- [x] **Step 3: Extract pagination**

Move pagination rendering into `ConversionPagination.tsx`. It receives `page` and `totalPages`.

- [x] **Step 4: Simplify page composition**

`page.tsx` should keep only:
- auth
- permission check
- search param page parsing
- `loadConversionList(page)`
- page heading
- empty/table/pagination composition

### Task 4: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [x] **Step 1: Run target test**

Run: `npm test -- app/admin/conversions/conversionListModel.test.ts`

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

Add Phase 5k to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `app/admin/conversions/page.tsx`.

No commit: the user explicitly requested no commit in this thread.
