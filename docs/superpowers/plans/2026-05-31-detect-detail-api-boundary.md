# Detect Detail API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure GET/DELETE permission and detection-run response mapping out of `app/api/detect/[id]/route.ts`.

**Architecture:** Add `detectDetailRouteModel.ts` beside the route. The model owns no-store headers, access blockers, DELETE ownership blockers, and status-specific response body mapping. The route keeps session lookup, Prisma reads/writes, and HTTP response construction.

**Tech Stack:** Next.js route handlers, TypeScript, Vitest.

---

### Task 1: Detect Detail Route Model

**Files:**
- Create: `app/api/detect/[id]/detectDetailRouteModel.test.ts`
- Create: `app/api/detect/[id]/detectDetailRouteModel.ts`
- Modify: `app/api/detect/[id]/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/detect/[id]/detectDetailRouteModel.test.ts` covering access blockers, DELETE ownership blockers, and status-specific response mapping for queued, running, completed, failed, and unknown statuses.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/detect/[id]/detectDetailRouteModel.test.ts`

Expected: FAIL because `./detectDetailRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/detect/[id]/detectDetailRouteModel.ts` with the tested helpers, then simplify `route.ts` to call them.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/detect/[id]/detectDetailRouteModel.test.ts
npm test -- tests/integration/p3_detect_get.test.ts
```

Expected: both pass.

- [x] **Step 5: Run full verification**

Run:

```bash
npm test
npm run build
git diff --check
```

Expected: test suite and build pass. `git diff --check` may print existing LF/CRLF warnings but must exit 0.

- [x] **Step 6: Update progress note**

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the detect-detail API split and latest verification counts.
