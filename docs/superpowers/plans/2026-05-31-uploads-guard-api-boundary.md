# Uploads Guard API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure upload guard path validation, run-id extraction, content-type lookup, and response cache headers out of `app/api/uploads/[...path]/route.ts`.

**Architecture:** Add `uploadsRouteModel.ts` beside the route. The model owns path part joining, traversal/absolute/backslash rejection, `run-images/<runId>/<filename>` whitelist matching, response error bodies, extension-to-content-type mapping, and file response headers. The route keeps authentication, permission checks, owner DB lookup, filesystem reads, and response transport.

**Tech Stack:** Next.js route handlers, filesystem reads, TypeScript, Vitest.

---

### Task 1: Uploads Guard Route Model

**Files:**
- Create: `app/api/uploads/[...path]/uploadsRouteModel.test.ts`
- Create: `app/api/uploads/[...path]/uploadsRouteModel.ts`
- Modify: `app/api/uploads/[...path]/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/uploads/[...path]/uploadsRouteModel.test.ts` covering valid run-image path parsing, traversal/backslash/absolute/shape blockers, error bodies, content-type lookup, and file response headers.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/uploads/[...path]/uploadsRouteModel.test.ts`

Expected: FAIL because `./uploadsRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `uploadsRouteModel.ts` with the tested helpers, then simplify the route handler while preserving auth, permission checks, DB owner check, filesystem read, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/uploads/[...path]/uploadsRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the uploads guard API split and latest verification counts.
