# Admin Case Detail API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure detail-response, update-payload, standard-module change, usage-count payload, and Prisma-not-found detection logic out of `app/api/admin/cases/[id]/route.ts`.

**Architecture:** Add `caseDetailRouteModel.ts` beside the route. The model owns response shaping, reviewer update data, standard-module change detection, standard-module usage update payloads, and P2025 recognition. The route keeps permission checks, schema validation, Prisma reads/writes, and transaction ordering.

**Tech Stack:** Next.js route handlers, Prisma payload types, TypeScript, Vitest.

---

### Task 1: Admin Case Detail Route Model

**Files:**
- Create: `app/api/admin/cases/[id]/caseDetailRouteModel.test.ts`
- Create: `app/api/admin/cases/[id]/caseDetailRouteModel.ts`
- Modify: `app/api/admin/cases/[id]/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/cases/[id]/caseDetailRouteModel.test.ts` covering detail/delete response bodies, reviewer update data, standard-module change detection, usage update payloads, and Prisma P2025 detection.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/cases/[id]/caseDetailRouteModel.test.ts`

Expected: FAIL because `./caseDetailRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/cases/[id]/caseDetailRouteModel.ts` with the tested helpers, then simplify `route.ts` to import those helpers while preserving permission, schema, and database behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/cases/[id]/caseDetailRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin-case-detail API split and latest verification counts.
