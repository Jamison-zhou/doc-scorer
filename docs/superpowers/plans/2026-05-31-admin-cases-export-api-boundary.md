# Admin Cases Export API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure cases-export query parsing, Prisma where construction, CSV escaping, reviewer formatting, CSV body assembly, export limit, and attachment headers out of `app/api/admin/cases/export/route.ts`.

**Architecture:** Add `caseExportRouteModel.ts` beside the export route. The model owns URL filter mapping, export where construction, CSV escaping, row serialization, UTF-8 BOM CSV assembly, and response headers. The route keeps permission checks, Prisma reads, and response transport.

**Tech Stack:** Next.js route handlers, Prisma where inputs, CSV formatting, TypeScript, Vitest.

---

### Task 1: Admin Cases Export Route Model

**Files:**
- Create: `app/api/admin/cases/export/caseExportRouteModel.test.ts`
- Create: `app/api/admin/cases/export/caseExportRouteModel.ts`
- Modify: `app/api/admin/cases/export/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/cases/export/caseExportRouteModel.test.ts` covering query parsing, where construction, CSV escaping, reviewer formatting, CSV body assembly, export limit, and export headers.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/cases/export/caseExportRouteModel.test.ts`

Expected: FAIL because `./caseExportRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `caseExportRouteModel.ts` with the tested helpers, then simplify the export route handler while preserving permission checks, Prisma selection/order, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/cases/export/caseExportRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin cases export API split and latest verification counts.
