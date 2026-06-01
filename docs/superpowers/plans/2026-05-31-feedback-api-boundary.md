# Feedback API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure feedback body validation, report issue lookup, run blockers, upsert payloads, and success response mapping out of `app/api/detect/[id]/feedback/route.ts`.

**Architecture:** Add a sibling `feedbackRouteModel.ts` beside the feedback route. The model owns deterministic parsing and mapping while `route.ts` keeps session loading, Prisma lookup/upsert, and HTTP response wiring.

**Tech Stack:** Next.js route handlers, TypeScript, Zod, Vitest.

---

### Task 1: Feedback Route Model

**Files:**
- Create: `app/api/detect/[id]/feedback/feedbackRouteModel.test.ts`
- Create: `app/api/detect/[id]/feedback/feedbackRouteModel.ts`
- Modify: `app/api/detect/[id]/feedback/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/detect/[id]/feedback/feedbackRouteModel.test.ts` covering body validation, report issue lookup, owner/admin/status blockers, upsert payloads, and success body mapping.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/detect/[id]/feedback/feedbackRouteModel.test.ts`

Expected: FAIL because `./feedbackRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/detect/[id]/feedback/feedbackRouteModel.ts` with the tested helpers, then simplify `route.ts` to call them.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/detect/[id]/feedback/feedbackRouteModel.test.ts
npm test -- tests/integration/p3_feedback_post.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the feedback API split and latest verification counts.
