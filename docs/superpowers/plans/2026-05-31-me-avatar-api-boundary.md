# Me Avatar API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure avatar upload validation, format mismatch checks, response bodies, avatar URL creation, and database update payload construction out of `app/api/me/avatar/route.ts`.

**Architecture:** Add `avatarRouteModel.ts` beside the route. The model owns form/file blockers, size and MIME blockers, magic-byte mismatch responses, image-processing/storage/database error bodies, extension normalization, avatar URL formatting, and Prisma update payload construction. The route keeps authentication, FormData parsing, file buffer conversion, image normalization, storage writes, rollback deletion, and database writes.

**Tech Stack:** Next.js route handlers, browser File/FormData types, avatar storage helpers, TypeScript, Vitest.

---

### Task 1: Me Avatar Route Model

**Files:**
- Create: `app/api/me/avatar/avatarRouteModel.test.ts`
- Create: `app/api/me/avatar/avatarRouteModel.ts`
- Modify: `app/api/me/avatar/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/me/avatar/avatarRouteModel.test.ts` covering multipart/form-data errors, file blockers, size blockers, unsupported MIME, magic-byte missing/mismatch, image/storage/database failure bodies, extension normalization, avatar URL creation, and update payloads.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/me/avatar/avatarRouteModel.test.ts`

Expected: FAIL because `./avatarRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/me/avatar/avatarRouteModel.ts` with the tested helpers, then simplify `route.ts` to import those helpers while preserving authentication, buffer reads, image processing, storage, database update, and rollback behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/me/avatar/avatarRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the me-avatar API split and latest verification counts.
