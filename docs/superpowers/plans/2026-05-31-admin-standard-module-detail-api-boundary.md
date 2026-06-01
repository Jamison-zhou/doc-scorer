# Admin Standard Module Detail API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure standard-module detail serialization, PATCH body validation, update payload construction, success body shaping, and small error bodies out of `app/api/admin/standard-modules/[id]/route.ts`.

**Architecture:** Add `standardModuleDetailRouteModel.ts` beside the route. The model owns not-found/invalid-input bodies, promoted-at serialization, PATCH body parsing, update data, and update response body. The route keeps permission checks, route params, Prisma reads/writes, JSON parsing transport, and response transport.

**Tech Stack:** Next.js route handlers, Prisma query/update results, TypeScript, Vitest.

---

### Task 1: Admin Standard Module Detail Route Model

**Files:**
- Create: `app/api/admin/standard-modules/[id]/standardModuleDetailRouteModel.test.ts`
- Create: `app/api/admin/standard-modules/[id]/standardModuleDetailRouteModel.ts`
- Modify: `app/api/admin/standard-modules/[id]/route.ts`

- [x] **Step 1: Write the failing test**

Create `standardModuleDetailRouteModel.test.ts` covering detail serialization, not-found/invalid-input bodies, PATCH boolean parsing, update data, and update response shaping.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/standard-modules/[id]/standardModuleDetailRouteModel.test.ts`

Expected: FAIL because `./standardModuleDetailRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `standardModuleDetailRouteModel.ts` with the tested helpers, then simplify the route handler while preserving permission checks, Prisma reads/writes, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/standard-modules/[id]/standardModuleDetailRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the standard-module detail API split and latest verification counts.
