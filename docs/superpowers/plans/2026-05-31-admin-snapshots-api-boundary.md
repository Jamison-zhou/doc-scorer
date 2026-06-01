# Admin Snapshots API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure snapshot list/create response shaping, create schema validation, creator fallback, detector-version constants, create payload construction, and unique-name error mapping out of `app/api/admin/snapshots/route.ts`.

**Architecture:** Add `snapshotsRouteModel.ts` beside the route. The model owns the Zod create schema, invalid-input bodies, list/created response DTOs, created-by fallback, snapshot create data payload, frozen detector versions, and Prisma P2002 detection. The route keeps permission checks, request JSON parsing, active LLM lookup, Prisma reads/writes, and response transport.

**Tech Stack:** Next.js route handlers, Zod, Prisma JSON payloads, TypeScript, Vitest.

---

### Task 1: Admin Snapshots Route Model

**Files:**
- Create: `app/api/admin/snapshots/snapshotsRouteModel.test.ts`
- Create: `app/api/admin/snapshots/snapshotsRouteModel.ts`
- Modify: `app/api/admin/snapshots/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/snapshots/snapshotsRouteModel.test.ts` covering create schema validation, invalid-input bodies, creator fallback, create data payloads, created/list responses, detector versions, and unique-name error detection.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/snapshots/snapshotsRouteModel.test.ts`

Expected: FAIL because `./snapshotsRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `snapshotsRouteModel.ts` with the tested helpers, then simplify the snapshots route handler while preserving permission checks, JSON parsing, active LLM lookup, Prisma reads/writes, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/snapshots/snapshotsRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin snapshots API split and latest verification counts.
