# Pattern Candidate Detail API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure pattern-candidate detail serialization, PATCH body/status validation, review update payloads, update response shaping, and small error/success bodies out of `app/api/admin/pattern-candidates/[id]/route.ts`.

**Architecture:** Add `patternCandidateDetailRouteModel.ts` beside the route. The model owns not-found/invalid-input bodies, candidate date serialization, PATCH body parsing, rejected/pending status validation, reviewer update data, update response DTOs, and delete success body. The route keeps permission checks, route params, request JSON parsing, Prisma reads/writes/deletes, and response transport.

**Tech Stack:** Next.js route handlers, Prisma query results, TypeScript, Vitest.

---

### Task 1: Pattern Candidate Detail Route Model

**Files:**
- Create: `app/api/admin/pattern-candidates/[id]/patternCandidateDetailRouteModel.test.ts`
- Create: `app/api/admin/pattern-candidates/[id]/patternCandidateDetailRouteModel.ts`
- Modify: `app/api/admin/pattern-candidates/[id]/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/pattern-candidates/[id]/patternCandidateDetailRouteModel.test.ts` covering candidate serialization, PATCH status validation, review update data, update response shaping, invalid/not-found/delete bodies.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/pattern-candidates/[id]/patternCandidateDetailRouteModel.test.ts`

Expected: FAIL because `./patternCandidateDetailRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `patternCandidateDetailRouteModel.ts` with the tested helpers, then simplify the route handler while preserving permission checks, Prisma reads/writes/deletes, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/pattern-candidates/[id]/patternCandidateDetailRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the pattern-candidate detail API split and latest verification counts.
