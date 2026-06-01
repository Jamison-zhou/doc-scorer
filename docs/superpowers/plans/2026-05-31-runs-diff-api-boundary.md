# Runs Diff API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure run-diff access checks, small error bodies, current-run blockers, previous-run query construction, no-previous response, and diff response shaping out of `app/api/runs/[id]/diff/route.ts`.

**Architecture:** Add `runDiffRouteModel.ts` beside the route. The model owns owner/admin access checks, unauthorized/not-found/forbidden/current-not-completed bodies, previous-run where construction, no-previous body, and response mapping for previous metadata plus calculated diff. The route keeps auth, route params, Prisma reads, report casts, diff calculation, and response transport.

**Tech Stack:** Next.js route handlers, Prisma query helpers, TypeScript, Vitest.

---

### Task 1: Runs Diff Route Model

**Files:**
- Create: `app/api/runs/[id]/diff/runDiffRouteModel.test.ts`
- Create: `app/api/runs/[id]/diff/runDiffRouteModel.ts`
- Modify: `app/api/runs/[id]/diff/route.ts`

- [x] **Step 1: Write the failing test**

Create `runDiffRouteModel.test.ts` covering access checks, stable error bodies, current-run blockers, previous-run where construction, no-previous body, and response body date formatting.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/runs/[id]/diff/runDiffRouteModel.test.ts`

Expected: FAIL because `./runDiffRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `runDiffRouteModel.ts` with the tested helpers, then simplify the route handler while preserving auth, Prisma reads, report flattening, diff calculation, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/runs/[id]/diff/runDiffRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the runs diff API split and latest verification counts.
