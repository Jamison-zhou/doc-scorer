# Admin Cases API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure list-query, filter, pagination, response, and manual-create payload logic out of `app/api/admin/cases/route.ts`.

**Architecture:** Add `casesRouteModel.ts` beside the route. The model owns URL query extraction, Prisma where construction, archived count helpers, pagination, list response shaping, run-link blockers, and create payload builders. The route keeps permission checks, schema validation, JSON parsing, Prisma reads/writes, and the transaction.

**Tech Stack:** Next.js route handlers, Prisma input types, TypeScript, Vitest.

---

### Task 1: Admin Cases Route Model

**Files:**
- Create: `app/api/admin/cases/casesRouteModel.test.ts`
- Create: `app/api/admin/cases/casesRouteModel.ts`
- Modify: `app/api/admin/cases/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/cases/casesRouteModel.test.ts` covering URL query extraction, list where construction, pagination/archived helpers, list response shaping, run-link blockers, and manual create payload builders.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/cases/casesRouteModel.test.ts`

Expected: FAIL because `./casesRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/cases/casesRouteModel.ts` with the tested helpers, then simplify `route.ts` to import those helpers while preserving permission, schema, and database behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/cases/casesRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin-cases API split and latest verification counts.
