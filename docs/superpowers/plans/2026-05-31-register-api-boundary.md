# Register API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure account parsing, roster validation, transaction blocker, uniqueness conflict, response, and create-payload logic out of `app/api/auth/register/route.ts`.

**Architecture:** Add `registerRouteModel.ts` beside the route. The model owns the Zod schema, account normalization, rate-limit retry formatting, roster blocker decisions, user create payloads, roster update payloads, transaction-domain errors, and Prisma P2002 translation. The route keeps request JSON parsing, rate-limit invocation, bcrypt hashing, Prisma reads/writes, and transaction ordering.

**Tech Stack:** Next.js route handlers, Zod, Prisma payload objects, TypeScript, Vitest.

---

### Task 1: Register Route Model

**Files:**
- Create: `app/api/auth/register/registerRouteModel.test.ts`
- Create: `app/api/auth/register/registerRouteModel.ts`
- Modify: `app/api/auth/register/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/auth/register/registerRouteModel.test.ts` covering schema validation, account normalization, rate-limit retry seconds, roster lookup/blockers, transaction roster blockers, create payloads, and P2002 conflict translation.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/auth/register/registerRouteModel.test.ts`

Expected: FAIL because `./registerRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/auth/register/registerRouteModel.ts` with the tested helpers, then simplify `route.ts` to import the schema and helpers while preserving rate-limit, bcrypt, and database behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/auth/register/registerRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the register API split and latest verification counts.
