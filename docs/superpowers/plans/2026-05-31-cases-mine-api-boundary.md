# Cases Mine API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure current-user case list query parsing, cursor handling, Prisma where/take construction, response mapping, cache headers, and unauthorized body out of `app/api/cases/mine/route.ts`.

**Architecture:** Add `casesMineRouteModel.ts` beside the route. The model owns query parsing, limit clamping, cursor-date parsing, where/take helpers, response page mapping, no-store headers, and unauthorized body. The route keeps auth, request URL access, Prisma reads, and response transport.

**Tech Stack:** Next.js route handlers, Prisma list queries, TypeScript, Vitest.

---

### Task 1: Cases Mine Route Model

**Files:**
- Create: `app/api/cases/mine/casesMineRouteModel.test.ts`
- Create: `app/api/cases/mine/casesMineRouteModel.ts`
- Modify: `app/api/cases/mine/route.ts`

- [x] **Step 1: Write the failing test**

Create `casesMineRouteModel.test.ts` covering unauthorized body, query parsing, cursor parsing, where/take helpers, response body mapping, hasMore/nextCursor behavior, and cache headers.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/cases/mine/casesMineRouteModel.test.ts`

Expected: FAIL because `./casesMineRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `casesMineRouteModel.ts` with the tested helpers, then simplify the route handler while preserving auth, Prisma query semantics, pagination semantics, response status, and cache headers.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/cases/mine/casesMineRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the cases/mine API split and latest verification counts.
