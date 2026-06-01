# Pattern Candidate Promote API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure pattern-candidate promotion response shaping and transaction payload construction out of `app/api/admin/pattern-candidates/[id]/promote/route.ts`.

**Architecture:** Add `patternCandidatePromoteRouteModel.ts` beside the route. The model owns not-found/already-promoted/name-conflict bodies, promoted-by selection, standard-module create data, pattern-candidate update data, and promotion success body. The route keeps permission checks, route params, Prisma lookups, transaction execution, and response transport.

**Tech Stack:** Next.js route handlers, Prisma transaction payloads, TypeScript, Vitest.

---

### Task 1: Pattern Candidate Promote Route Model

**Files:**
- Create: `app/api/admin/pattern-candidates/[id]/promote/patternCandidatePromoteRouteModel.test.ts`
- Create: `app/api/admin/pattern-candidates/[id]/promote/patternCandidatePromoteRouteModel.ts`
- Modify: `app/api/admin/pattern-candidates/[id]/promote/route.ts`

- [x] **Step 1: Write the failing test**

Create `patternCandidatePromoteRouteModel.test.ts` covering not-found/already-promoted/name-conflict bodies, promoted-by selection, standard-module create data, candidate update data, and success body.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/pattern-candidates/[id]/promote/patternCandidatePromoteRouteModel.test.ts`

Expected: FAIL because `./patternCandidatePromoteRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `patternCandidatePromoteRouteModel.ts` with the tested helpers, then simplify the route handler while preserving permission checks, Prisma reads/writes, transaction ordering, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/pattern-candidates/[id]/promote/patternCandidatePromoteRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the pattern-candidate promote API split and latest verification counts.
