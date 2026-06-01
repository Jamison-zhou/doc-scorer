# Admin Case Generate Breakdown API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure source-text selection, project-name derivation, response bodies, generated-by selection, update payload construction, and success response shaping out of `app/api/admin/cases/[id]/generate-breakdown/route.ts`.

**Architecture:** Add `caseGenerateBreakdownRouteModel.ts` beside the route. The model owns not-found/no-source/LLM error bodies, source text extraction, source text validation, project-name fallback, generated-by derivation, case update data, and success body. The route keeps permission checks, route params, Prisma reads/writes, LLM creation, breakdown generation, and response transport.

**Tech Stack:** Next.js route handlers, Prisma update payloads, TypeScript, Vitest.

---

### Task 1: Case Generate Breakdown Route Model

**Files:**
- Create: `app/api/admin/cases/[id]/generate-breakdown/caseGenerateBreakdownRouteModel.test.ts`
- Create: `app/api/admin/cases/[id]/generate-breakdown/caseGenerateBreakdownRouteModel.ts`
- Modify: `app/api/admin/cases/[id]/generate-breakdown/route.ts`

- [x] **Step 1: Write the failing test**

Create `caseGenerateBreakdownRouteModel.test.ts` covering source text extraction/validation, project-name derivation, error bodies, generated-by fallback, update payload, and success body.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/cases/[id]/generate-breakdown/caseGenerateBreakdownRouteModel.test.ts`

Expected: FAIL because `./caseGenerateBreakdownRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `caseGenerateBreakdownRouteModel.ts` with the tested helpers, then simplify the route handler while preserving permission checks, Prisma reads/writes, LLM creation, and breakdown generation.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/cases/[id]/generate-breakdown/caseGenerateBreakdownRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin case generate-breakdown API split and latest verification counts.
