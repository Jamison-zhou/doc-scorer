# Detect Preflight API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure preflight error/success body shaping, multipart field validation, previous-run blockers, empty-text fallback, and recommendation logic out of `app/api/detect/preflight/route.ts`.

**Architecture:** Add `preflightRouteModel.ts` beside the route. The model owns typed response bodies, form field blockers, previous-run ownership/status blockers, no-comparable-text fallback, and baseline/verification recommendation. The route keeps authentication, FormData parsing, Prisma reads, document parsing, and change detection execution.

**Tech Stack:** Next.js route handlers, browser File/FormData types, TypeScript, Vitest.

---

### Task 1: Detect Preflight Route Model

**Files:**
- Create: `app/api/detect/preflight/preflightRouteModel.test.ts`
- Create: `app/api/detect/preflight/preflightRouteModel.ts`
- Modify: `app/api/detect/preflight/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/detect/preflight/preflightRouteModel.test.ts` covering error body shaping, form field validation, previous-run blockers, no-comparable-text fallback, and recommendation logic.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/detect/preflight/preflightRouteModel.test.ts`

Expected: FAIL because `./preflightRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/detect/preflight/preflightRouteModel.ts` with the tested helpers, then simplify `route.ts` to import those helpers while preserving auth, DB, document parsing, and change detection behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/detect/preflight/preflightRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the detect preflight API split and latest verification counts.
