# Conversions API Route Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure request parsing, run validation, project-name fallback, pagination, and response mapping out of `/api/admin/conversions`.

**Architecture:** Add `conversionsRouteModel.ts` beside the route. The model exposes deterministic helpers while `route.ts` keeps permission checks, Prisma calls, LLM calls, and conversion state updates.

**Tech Stack:** Next.js route handlers, TypeScript, Vitest.

---

### Task 1: Conversions API Model

**Files:**
- Create: `app/api/admin/conversions/conversionsRouteModel.test.ts`
- Create: `app/api/admin/conversions/conversionsRouteModel.ts`
- Modify: `app/api/admin/conversions/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/conversions/conversionsRouteModel.test.ts` covering run-id parsing, run blockers, project-name fallback, list params, and list item mapping.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/conversions/conversionsRouteModel.test.ts`

Expected: FAIL because `./conversionsRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/conversions/conversionsRouteModel.ts` with the tested helpers, then simplify `app/api/admin/conversions/route.ts` to call them.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/conversions/conversionsRouteModel.test.ts
npm test -- app/admin/conversions/conversionListModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the conversion API split and latest verification counts.
