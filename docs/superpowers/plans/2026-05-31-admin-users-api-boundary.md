# Admin Users API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure user-create schema, email normalization, default quota, initial-password, create payload, and response logic out of `app/api/admin/users/route.ts`.

**Architecture:** Add `usersRouteModel.ts` beside the route. The model owns the Zod create schema, active role list, email normalization, default quota rule, initial-password formatting, create data payload, and response shaping. The route keeps permission checks, JSON parsing, bcrypt hashing, Prisma reads/writes, and random byte generation.

**Tech Stack:** Next.js route handlers, Zod, bcrypt, Prisma payload objects, TypeScript, Vitest.

---

### Task 1: Admin Users Route Model

**Files:**
- Create: `app/api/admin/users/usersRouteModel.test.ts`
- Create: `app/api/admin/users/usersRouteModel.ts`
- Modify: `app/api/admin/users/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/users/usersRouteModel.test.ts` covering schema defaults, email normalization, quota defaults, initial-password formatting, create payloads, and response shaping.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/users/usersRouteModel.test.ts`

Expected: FAIL because `./usersRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/users/usersRouteModel.ts` with the tested helpers, then simplify `route.ts` to import the schema and helpers while preserving permission, bcrypt, and database behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/users/usersRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin-users API split and latest verification counts.
