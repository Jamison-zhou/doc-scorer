# Admin Users Import CSV API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure CSV import file validation, row-limit response, import counters, failed-row error shaping, random password formatting, and create/update payload logic out of `app/api/admin/users/import-csv/route.ts`.

**Architecture:** Add `importCsvRouteModel.ts` beside the route. The model owns multipart file blockers, max-row checks, import result construction/mutation, per-row failure errors, random-password formatting, and user create/update payload construction. The route keeps permission checks, FormData parsing, CSV parsing, bcrypt hashing, random byte generation, and Prisma reads/writes.

**Tech Stack:** Next.js route handlers, browser File/FormData types, Prisma payload objects, TypeScript, Vitest.

---

### Task 1: Admin Users Import CSV Route Model

**Files:**
- Create: `app/api/admin/users/import-csv/importCsvRouteModel.test.ts`
- Create: `app/api/admin/users/import-csv/importCsvRouteModel.ts`
- Modify: `app/api/admin/users/import-csv/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/users/import-csv/importCsvRouteModel.test.ts` covering file blockers, row-limit response, result counters, failed-row errors, random password formatting, update payloads, and create payloads.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/users/import-csv/importCsvRouteModel.test.ts`

Expected: FAIL because `./importCsvRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/users/import-csv/importCsvRouteModel.ts` with the tested helpers, then simplify `route.ts` to import those helpers while preserving permission, CSV parsing, bcrypt, random bytes, and database behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/users/import-csv/importCsvRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin users import-csv API split and latest verification counts.
