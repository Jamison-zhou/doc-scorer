# Conversion Detail Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `app/admin/conversions/[id]/page.tsx` by extracting conversion-detail data loading, deterministic display helpers, header rendering, status notices, and the breakdown section wiring.

**Architecture:** Keep auth/permission checks, route param extraction, `notFound()`, and page composition in `page.tsx`. Move Prisma detail loading to `conversionDetailData.ts`, pure title/link/status helpers to `conversionDetailModel.ts`, and the header/status/breakdown rendering into focused server components. Reuse the existing `BreakdownView` generate-request mode.

**Tech Stack:** Next.js App Router server components, Prisma, Vitest, existing admin components.

---

### Task 1: Conversion Detail Model Helpers And Tests

**Files:**
- Create: `app/admin/conversions/[id]/conversionDetailTypes.ts`
- Create: `app/admin/conversions/[id]/conversionDetailModel.ts`
- Create: `app/admin/conversions/[id]/conversionDetailModel.test.ts`

- [x] **Step 1: Add target tests**

Cover:

```ts
const conversion = detailRecord({ id: "abcdef1234567890", run_id: "run-1" });

expect(getConversionShortId(conversion.id)).toBe("abcdef123456");
expect(getConversionProjectTitle(conversion)).toBe("项目 A");
expect(getConversionFileName(conversion)).toBe("需求.docx");
expect(getConversionProjectTitle(detailRecord({ run: null }))).toBe("(未识别项目)");
expect(getConversionFileName(detailRecord({ run: null }))).toBe("(文件已删除)");
expect(getConversionRunHref(conversion)).toBe("/admin/runlogs/run-1");
expect(getConversionRunHref(detailRecord({ run: null }))).toBeNull();
expect(getConversionElapsedLabel(detailRecord({
  created_at: new Date("2026-05-31T00:00:00Z"),
  completed_at: new Date("2026-05-31T00:01:30Z"),
}))).toBe("耗时 90s");
expect(getConversionElapsedLabel(detailRecord({ completed_at: null }))).toBeNull();
expect(getConversionCreatedLabel(conversion)).toBe("创建 2026-05-31 01:02");
expect(getConversionErrorMessage(detailRecord({ error_message: null }))).toBe("未知错误");
expect(getConversionGeneratedAt(detailRecord({ completed_at: new Date("2026-05-31T00:00:00Z") }))).toBe("2026-05-31T00:00:00.000Z");
expect(buildConversionGenerateRequest("run-1")).toEqual({ url: "/api/admin/conversions", method: "POST", body: { runId: "run-1" } });
```

- [x] **Step 2: Run target test and confirm it fails**

Run: `npm test -- app/admin/conversions/[id]/conversionDetailModel.test.ts`

Expected: fail because detail model modules do not exist.

- [x] **Step 3: Create types and model module**

Export:
- `ConversionDetailRecord`
- `ConversionGenerateRequest`
- `getConversionShortId`
- `getConversionProjectTitle`
- `getConversionFileName`
- `getConversionRunHref`
- `getConversionCreatedLabel`
- `getConversionElapsedLabel`
- `getConversionErrorMessage`
- `getConversionGeneratedAt`
- `buildConversionGenerateRequest`

- [x] **Step 4: Run target test**

Run: `npm test -- app/admin/conversions/[id]/conversionDetailModel.test.ts`

Expected: pass.

### Task 2: Data Loader Boundary

**Files:**
- Create: `app/admin/conversions/[id]/conversionDetailData.ts`
- Modify: `app/admin/conversions/[id]/page.tsx`

- [x] **Step 1: Move Prisma detail loading**

Create `loadConversionDetail(id: string): Promise<ConversionDetailRecord | null>` using the current `db.requirementConversion.findUnique` select.

- [x] **Step 2: Wire page data loading**

Update `page.tsx` to call `loadConversionDetail(id)` and remove inline database access.

### Task 3: Detail Rendering Components

**Files:**
- Create: `app/admin/conversions/[id]/ConversionDetailBreadcrumb.tsx`
- Create: `app/admin/conversions/[id]/ConversionDetailHeader.tsx`
- Create: `app/admin/conversions/[id]/ConversionStatusNotice.tsx`
- Create: `app/admin/conversions/[id]/ConversionBreakdownSection.tsx`
- Modify: `app/admin/conversions/[id]/page.tsx`

- [x] **Step 1: Extract breadcrumb**

Move the breadcrumb row into `ConversionDetailBreadcrumb.tsx`. It receives `conversion: ConversionDetailRecord`.

- [x] **Step 2: Extract header**

Move project title, file name, run link, user, created time, and elapsed display into `ConversionDetailHeader.tsx`.

- [x] **Step 3: Extract status notices**

Move pending and failed notice rendering into `ConversionStatusNotice.tsx`.

- [x] **Step 4: Extract breakdown section wiring**

Move `BreakdownView` usage and `RequirementsBreakdown` casting into `ConversionBreakdownSection.tsx`.

- [x] **Step 5: Simplify page composition**

`page.tsx` should keep only:
- auth
- permission check
- route param extraction
- `loadConversionDetail(id)`
- `notFound()` if absent
- the four extracted detail components

### Task 4: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [x] **Step 1: Run target test**

Run: `npm test -- app/admin/conversions/[id]/conversionDetailModel.test.ts`

Expected: pass.

- [x] **Step 2: Run full tests**

Run: `npm test`

Expected: pass with the known skipped true-DB suites.

- [x] **Step 3: Run production build**

Run: `npm run build`

Expected: pass; known warnings may remain (`pg-native`, `app/layout.tsx` custom font, Prisma static-generation warning).

- [x] **Step 4: Run whitespace check**

Run: `git diff --check`

Expected: exit code 0. LF/CRLF warnings are acceptable on this Windows workspace.

- [x] **Step 5: Update progress notes**

Add Phase 5l to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `app/admin/conversions/[id]/page.tsx`.

No commit: the user explicitly requested no commit in this thread.
