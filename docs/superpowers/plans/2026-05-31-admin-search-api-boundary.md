# Admin Search API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure search query normalization, result mapping, labels, and date formatting out of `app/api/admin/search/route.ts`.

**Architecture:** Add `searchRouteModel.ts` beside the route. The model owns `SearchResult`, `SEARCH_PER_TYPE`, label helpers, date formatting, and mapping four query result groups into command-palette results. The route keeps permission checks and Prisma queries.

**Tech Stack:** Next.js route handlers, TypeScript, Vitest.

---

### Task 1: Admin Search Route Model

**Files:**
- Create: `app/api/admin/search/searchRouteModel.test.ts`
- Create: `app/api/admin/search/searchRouteModel.ts`
- Modify: `app/api/admin/search/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/search/searchRouteModel.test.ts` covering query normalization, role/status/outcome labels, date formatting, and combined result mapping for user/file/run/case rows.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/search/searchRouteModel.test.ts`

Expected: FAIL because `./searchRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/search/searchRouteModel.ts` with the tested helpers, then simplify `route.ts` to import `SEARCH_PER_TYPE`, `getAdminSearchQuery`, and `buildAdminSearchResults`. Re-export `SearchResult` from the route for existing imports.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/search/searchRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin-search API split and latest verification counts.
