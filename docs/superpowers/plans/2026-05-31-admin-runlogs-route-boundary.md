# Admin Runlogs Route Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure runlogs list serialization, CSV export formatting, export headers, stats cutoff, percentile calculation, provider-token summary, and cache headers out of `app/api/admin/runlogs/route.ts`, `app/api/admin/runlogs/export/route.ts`, and `app/api/admin/runlogs/stats/route.ts`.

**Architecture:** Add `runlogsRouteModel.ts` beside the runlogs route. The model owns list row DTO mapping, CSV escaping/formula protection, elapsed-time formatting, CSV body assembly, export filename headers, 30-day cutoff calculation, latency percentiles, fail rate, provider token summary, and stats cache headers. The routes keep permission checks, URL parsing, Prisma queries, and response transport.

**Tech Stack:** Next.js route handlers, Prisma query results, CSV formatting, TypeScript, Vitest.

---

### Task 1: Admin Runlogs Route Model

**Files:**
- Create: `app/api/admin/runlogs/runlogsRouteModel.test.ts`
- Create: `app/api/admin/runlogs/runlogsRouteModel.ts`
- Modify: `app/api/admin/runlogs/route.ts`
- Modify: `app/api/admin/runlogs/export/route.ts`
- Modify: `app/api/admin/runlogs/stats/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/runlogs/runlogsRouteModel.test.ts` covering list row serialization, CSV escaping/formula protection, CSV body assembly, export headers, stats cutoff, latency percentiles, fail rate, provider token summary, and cache headers.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/runlogs/runlogsRouteModel.test.ts`

Expected: FAIL because `./runlogsRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `runlogsRouteModel.ts` with the tested helpers, then simplify the list, export, and stats route handlers while preserving permission checks, URL parsing, Prisma reads, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/runlogs/runlogsRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin runlogs route split and latest verification counts.
