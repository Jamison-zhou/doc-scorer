# Admin User Detail API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure user-detail response, patch schema, empty-patch/self-guard, force-logout decision, delete payload, and Prisma-not-found detection logic out of `app/api/admin/users/[id]/route.ts`.

**Architecture:** Add `userDetailRouteModel.ts` beside the route. The model owns patch validation schema, response bodies, self-protection blockers, force-logout decisions, soft-delete payload, and P2025 recognition. The route keeps permission checks, JSON parsing, Prisma reads/writes, and force-logout side effects.

**Tech Stack:** Next.js route handlers, Zod, Prisma payload objects, TypeScript, Vitest.

---

### Task 1: Admin User Detail Route Model

**Files:**
- Create: `app/api/admin/users/[id]/userDetailRouteModel.test.ts`
- Create: `app/api/admin/users/[id]/userDetailRouteModel.ts`
- Modify: `app/api/admin/users/[id]/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/users/[id]/userDetailRouteModel.test.ts` covering patch schema validation, response bodies, empty patch guard, self role/is_active guards, force logout decision, soft-delete payload, and P2025 detection.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/users/[id]/userDetailRouteModel.test.ts`

Expected: FAIL because `./userDetailRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/users/[id]/userDetailRouteModel.ts` with the tested helpers, then simplify `route.ts` to import the schema and helpers while preserving permission, database, and force-logout behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/users/[id]/userDetailRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin-user-detail API split and latest verification counts.
