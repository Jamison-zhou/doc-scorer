# Admin Run File Response Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move shared raw-DOCX and preview-PDF response rules out of `app/api/admin/runs/[id]/raw-docx/route.ts` and `app/api/admin/runs/[id]/preview-pdf/route.ts`.

**Architecture:** Add `runFileResponseModel.ts` under `app/api/admin/runs/[id]/`. The model owns not-found/deleted/unsupported blockers, storage-read failure body, PDF-convert failure body, DOCX-to-PDF filename conversion, RFC 5987 inline filename headers, and content-type/cache headers. The routes keep permission checks, route param extraction, Prisma lookup, storage reads, Word conversion, and response transport.

**Tech Stack:** Next.js route handlers, storage buffers, Word-to-PDF conversion, TypeScript, Vitest.

---

### Task 1: Admin Run File Response Model

**Files:**
- Create: `app/api/admin/runs/[id]/runFileResponseModel.test.ts`
- Create: `app/api/admin/runs/[id]/runFileResponseModel.ts`
- Modify: `app/api/admin/runs/[id]/raw-docx/route.ts`
- Modify: `app/api/admin/runs/[id]/preview-pdf/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/runs/[id]/runFileResponseModel.test.ts` covering run/file blockers, storage and PDF error bodies, PDF filename derivation, and inline file response headers.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/runs/[id]/runFileResponseModel.test.ts`

Expected: FAIL because `./runFileResponseModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `runFileResponseModel.ts` with the tested helpers, then simplify raw-docx and preview-pdf route handlers to use the shared model while preserving permission, DB, storage, and conversion behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/runs/[id]/runFileResponseModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin run file response split and latest verification counts.
