# Attach Solution API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure validation and payload-building logic out of `app/api/runs/[id]/attach-solution/route.ts`.

**Architecture:** Add a sibling `attachSolutionRouteModel.ts` with deterministic helpers for upload limits, docx acceptance, file IDs, run blockers, title derivation, and Prisma data payloads. Keep authentication, storage, magic-byte checks, DB writes, and notifications in the route handler.

**Tech Stack:** Next.js route handlers, TypeScript, Vitest.

---

### Task 1: Attach Solution Route Model

**Files:**
- Create: `app/api/runs/[id]/attach-solution/attachSolutionRouteModel.test.ts`
- Create: `app/api/runs/[id]/attach-solution/attachSolutionRouteModel.ts`
- Modify: `app/api/runs/[id]/attach-solution/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/runs/[id]/attach-solution/attachSolutionRouteModel.test.ts` covering upload limits, supported docx checks, file-id formatting, run blockers, title derivation, uploaded-file payloads, solution payloads, and project-case payloads.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/runs/[id]/attach-solution/attachSolutionRouteModel.test.ts`

Expected: FAIL because `./attachSolutionRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/runs/[id]/attach-solution/attachSolutionRouteModel.ts` with the tested helpers, then simplify `route.ts` to call those helpers.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/runs/[id]/attach-solution/attachSolutionRouteModel.test.ts
npm test -- app/api/runs/[id]/attach-solution/route.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the attach-solution API split and latest verification counts.
