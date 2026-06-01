# Admin Sidebar Counts API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure sidebar-count cutoff calculation, raw SQL row mapping, fallback body, and cache headers out of `app/api/admin/sidebar-counts/route.ts`.

**Architecture:** Add `sidebarCountsRouteModel.ts` beside the route. The model owns the 30-day cutoff helper, BigInt-to-number response mapping, all-zero fallback body, and cache headers. The route keeps permission checks, the single raw SQL roundtrip, error catching, and response transport.

**Tech Stack:** Next.js route handlers, Prisma raw SQL results, TypeScript, Vitest.

---

### Task 1: Admin Sidebar Counts Route Model

**Files:**
- Create: `app/api/admin/sidebar-counts/sidebarCountsRouteModel.test.ts`
- Create: `app/api/admin/sidebar-counts/sidebarCountsRouteModel.ts`
- Modify: `app/api/admin/sidebar-counts/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/sidebar-counts/sidebarCountsRouteModel.test.ts` covering cutoff calculation, raw-row mapping, missing row fallback, explicit fallback body, and cache headers.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/sidebar-counts/sidebarCountsRouteModel.test.ts`

Expected: FAIL because `./sidebarCountsRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `sidebarCountsRouteModel.ts` with the tested helpers, then simplify the route handler while preserving permission checks, raw SQL query, fallback behavior, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/sidebar-counts/sidebarCountsRouteModel.test.ts
```

Expected: pass.

- [x] **Step 5: Run full verification**

Run:

```bash
npm test
npm run build
git diff --check
```

Expected: test suite and build pass. `git diff --check` may print existing LF/CRLF warnings but must exit 0.

- [x] **Step 6: Update progress note**

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin sidebar-counts API split and latest verification counts.
