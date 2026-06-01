# Runs Rerun API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move shared pure rerun/baseline-rerun access checks, response bodies, run-create payloads, quota responses, enqueue payloads, and success bodies out of `app/api/runs/[id]/rerun/route.ts` and `app/api/runs/[id]/rerun-baseline/route.ts`.

**Architecture:** Add `runRerunRouteModel.ts` beside the `[id]` route folder. The model owns owner/admin checks, small error bodies, mode-specific file-gone/internal-error/success bodies, quota response mapping, create data, and queue payloads. The two route handlers keep auth, route params, Prisma lookups/writes, quota lookup, queue execution, and response transport.

**Tech Stack:** Next.js route handlers, Prisma create payloads, queue payloads, TypeScript, Vitest.

---

### Task 1: Runs Rerun Route Model

**Files:**
- Create: `app/api/runs/[id]/runRerunRouteModel.test.ts`
- Create: `app/api/runs/[id]/runRerunRouteModel.ts`
- Modify: `app/api/runs/[id]/rerun/route.ts`
- Modify: `app/api/runs/[id]/rerun-baseline/route.ts`

- [x] **Step 1: Write the failing test**

Create `runRerunRouteModel.test.ts` covering access checks, common error bodies, quota mapping, mode-specific file-gone/internal/success bodies, create data, and queue payloads.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/runs/[id]/runRerunRouteModel.test.ts`

Expected: FAIL because `./runRerunRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `runRerunRouteModel.ts` with the tested helpers, then simplify both rerun route handlers while preserving auth, Prisma reads/writes, quota checks, queue behavior, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/runs/[id]/runRerunRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the shared rerun API split and latest verification counts.
