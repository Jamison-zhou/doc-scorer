# Detect Download API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure detection-report download access checks, no-store error bodies, completed-status blocker, pretty JSON body creation, UTC date formatting, attachment filename, and response headers out of `app/api/detect/[id]/download/route.ts`.

**Architecture:** Add `downloadRouteModel.ts` beside the route. The model owns unauthenticated/not-found/forbidden/not-ready response bodies, owner/admin access decisions, completed-status blockers, pretty JSON serialization, report filename/date formatting, and attachment headers. The route keeps session lookup, route param extraction, Prisma lookup, and response transport.

**Tech Stack:** Next.js route handlers, Prisma JSON values, TypeScript, Vitest.

---

### Task 1: Detect Download Route Model

**Files:**
- Create: `app/api/detect/[id]/download/downloadRouteModel.test.ts`
- Create: `app/api/detect/[id]/download/downloadRouteModel.ts`
- Modify: `app/api/detect/[id]/download/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/detect/[id]/download/downloadRouteModel.test.ts` covering error bodies, access decisions, not-ready blockers, pretty JSON fallback, UTC date formatting, attachment filename, and response headers.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/detect/[id]/download/downloadRouteModel.test.ts`

Expected: FAIL because `./downloadRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/detect/[id]/download/downloadRouteModel.ts` with the tested helpers, then simplify `route.ts` to import those helpers while preserving auth, DB lookup, route params, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/detect/[id]/download/downloadRouteModel.test.ts
npm test -- tests/integration/p3_detect_download.test.ts
```

Expected: both pass.

- [x] **Step 5: Run full verification**

Run:

```bash
npm test
npm run build
git diff --check
```

Expected: test suite and build pass. `git diff --check` may print existing LF/CRLF warnings but must exit 0.

- [x] **Step 6: Update progress note**

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the detect-download API split and latest verification counts.
