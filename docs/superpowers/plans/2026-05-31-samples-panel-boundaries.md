# Samples Panel Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `components/admin/SamplesPanel.tsx` by extracting sample-list types, deterministic filtering/KPI/date helpers, disabled action icons, and focused read-only samples components.

**Architecture:** Keep the selected category state in `SamplesPanel.tsx`. Move pure list calculations to `samplesPanelModel.ts` with tests, shared row/category contracts to `samplesPanelTypes.ts`, icons to `SamplesPanelIcons.tsx`, and rendering sections into focused components. Preserve the current read-only/disabled regression UX.

**Tech Stack:** React client component, Vitest, existing admin CSS classes.

---

### Task 1: Samples Model Helpers And Tests

**Files:**
- Create: `components/admin/samplesPanelTypes.ts`
- Create: `components/admin/samplesPanelModel.ts`
- Create: `components/admin/samplesPanelModel.test.ts`

- [x] **Step 1: Add target tests**

Cover:

```ts
expect(filterSamples(rows, "all")).toEqual(rows);
expect(filterSamples(rows, "合同").map((row) => row.id)).toEqual(["a"]);
expect(sumExpectedIssues(rows)).toBe(5);
expect(formatSampleUploadedAt("2026-05-31T01:02:00.000Z")).toBe("2026-05-31 01:02");
expect(getSampleEmptyMessage([], "all")).toBe("还没有样本。后续阶段开放上传接口后再添加。");
expect(getSampleEmptyMessage(rows, "缺失分类")).toBe("没有符合分类的样本。");
expect(buildSampleKpis(rows, categories)).toEqual([
  { label: "样本总数", value: "2", sub: "2 个分类" },
  { label: "期望问题总数", value: "5", sub: "所有样本标注的期望问题之和" },
  { label: "上次回归", value: "—", sub: "回归测试待接入" },
  { label: "通过率", value: "—", sub: "回归测试待接入" },
]);
```

- [x] **Step 2: Run target test and confirm it fails**

Run: `npm test -- components/admin/samplesPanelModel.test.ts`

Expected: fail because model modules do not exist.

- [x] **Step 3: Create types and model module**

Export:
- `SampleRow`
- `SampleCategory`
- `SampleCategoryKey`
- `SampleKpi`
- `filterSamples`
- `sumExpectedIssues`
- `formatSampleUploadedAt`
- `getSampleEmptyMessage`
- `buildSampleKpis`

- [x] **Step 4: Run target test**

Run: `npm test -- components/admin/samplesPanelModel.test.ts`

Expected: pass.

### Task 2: Samples Rendering Components

**Files:**
- Create: `components/admin/SamplesPanelIcons.tsx`
- Create: `components/admin/SamplesPanelActions.tsx`
- Create: `components/admin/SamplesReadinessNotice.tsx`
- Create: `components/admin/SamplesKpiStrip.tsx`
- Create: `components/admin/SamplesCategoryFilter.tsx`
- Create: `components/admin/SamplesTable.tsx`
- Create: `components/admin/SamplesRegressionFootnote.tsx`
- Modify: `components/admin/SamplesPanel.tsx`

- [x] **Step 1: Extract icons and disabled actions**

Move the refresh/plus SVG icons into `SamplesPanelIcons.tsx`. Move the header action buttons into `SamplesPanelActions.tsx`.

- [x] **Step 2: Extract read-only notice and KPI strip**

Move the development notice into `SamplesReadinessNotice.tsx`. Move the KPI cards into `SamplesKpiStrip.tsx`.

- [x] **Step 3: Extract category filter**

Move the category chips into `SamplesCategoryFilter.tsx`. It receives `selected`, `rows`, `filtered`, `categories`, and `onSelect`.

- [x] **Step 4: Extract table and footnote**

Move table rendering into `SamplesTable.tsx` and the explanatory footer into `SamplesRegressionFootnote.tsx`.

- [x] **Step 5: Simplify main panel**

`SamplesPanel.tsx` should keep only:
- `"use client"`
- state for `selectedCategory`
- calls to `filterSamples`
- page header
- extracted section components
- re-export `SampleRow` for `app/admin/samples/page.tsx`

### Task 3: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [x] **Step 1: Run target test**

Run: `npm test -- components/admin/samplesPanelModel.test.ts`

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

Add Phase 5n to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `components/admin/SamplesPanel.tsx`.

No commit: the user explicitly requested no commit in this thread.
