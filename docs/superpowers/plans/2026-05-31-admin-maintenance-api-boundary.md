# Admin Maintenance API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure maintenance request validation, cutoff/operator derivation, confirmation response, log-line creation, affected-count response, orphan-id mapping, and candidate-stat response shaping out of `app/api/admin/maintenance/route.ts`.

**Architecture:** Add `maintenanceRouteModel.ts` beside the route. The model owns Zod body parsing, error bodies, cutoff calculation, operator fallback, destructive-operation confirmation message, audit log line, small response DTOs, and orphan solution ID extraction. The route keeps permission checks, request JSON parsing, database writes/reads, trace purge invocation, and response transport.

**Tech Stack:** Next.js route handlers, Zod, Prisma query payloads, TypeScript, Vitest.

---

### Task 1: Admin Maintenance Route Model

**Files:**
- Create: `app/api/admin/maintenance/maintenanceRouteModel.test.ts`
- Create: `app/api/admin/maintenance/maintenanceRouteModel.ts`
- Modify: `app/api/admin/maintenance/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/maintenance/maintenanceRouteModel.test.ts` covering body parsing/default days, invalid input bodies, cutoff dates, operator fallback, confirm-required bodies, log lines, affected responses, orphan ID mapping, and candidate response shaping.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/maintenance/maintenanceRouteModel.test.ts`

Expected: FAIL because `./maintenanceRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/maintenance/maintenanceRouteModel.ts` with the tested helpers, then simplify `route.ts` to import those helpers while preserving permission checks, JSON parsing, database mutations/reads, and purge behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/maintenance/maintenanceRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin maintenance API split and latest verification counts.
