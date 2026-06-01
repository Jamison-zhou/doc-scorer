# Samples Page Data Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move `/admin/samples` server data shaping out of the page component into a small tested model module.

**Architecture:** Add `samplesPageModel.ts` beside the route page. It owns expected-issue counting, row mapping, category aggregation, and final page-data assembly. The page keeps only auth, permission checks, Prisma loading, and rendering.

**Tech Stack:** Next.js Server Components, TypeScript, Vitest.

---

### Task 1: Samples Page Model

**Files:**
- Create: `app/admin/samples/samplesPageModel.test.ts`
- Create: `app/admin/samples/samplesPageModel.ts`
- Modify: `app/admin/samples/page.tsx`

- [x] **Step 1: Write the failing test**

Create `app/admin/samples/samplesPageModel.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  buildSampleCategories,
  buildSamplesPageData,
  countExpectedIssues,
  toSampleRow,
} from "./samplesPageModel";

describe("samplesPageModel", () => {
  it("counts expected issues from supported JSON shapes", () => {
    expect(countExpectedIssues(["a", "b"])).toBe(2);
    expect(countExpectedIssues({ issues: ["a", "b", "c"], ignored: true })).toBe(3);
    expect(countExpectedIssues({ high: 1, low: 2 })).toBe(2);
    expect(countExpectedIssues(null)).toBe(0);
    expect(countExpectedIssues("none")).toBe(0);
  });

  it("maps database samples to panel rows", () => {
    expect(
      toSampleRow({
        id: "sample-1",
        name: "Case A",
        category: "contract",
        storage_path: "samples/a.docx",
        expected_issues: { issues: ["missing", "vague"] },
        uploaded_by: "admin",
        uploaded_at: new Date("2026-05-31T01:02:03Z"),
      }),
    ).toEqual({
      id: "sample-1",
      name: "Case A",
      category: "contract",
      storage_path: "samples/a.docx",
      expected_issues_count: 2,
      uploaded_by: "admin",
      uploaded_at: "2026-05-31T01:02:03.000Z",
    });
  });

  it("builds category counts in first-seen order", () => {
    expect(
      buildSampleCategories([
        { category: "contract" },
        { category: "canteen" },
        { category: "contract" },
      ]),
    ).toEqual([
      { name: "contract", count: 2 },
      { name: "canteen", count: 1 },
    ]);
  });

  it("assembles rows and categories together", () => {
    const data = buildSamplesPageData([
      {
        id: "sample-1",
        name: "Case A",
        category: "contract",
        storage_path: "samples/a.docx",
        expected_issues: ["x"],
        uploaded_by: "admin",
        uploaded_at: new Date("2026-05-31T01:02:03Z"),
      },
      {
        id: "sample-2",
        name: "Case B",
        category: "contract",
        storage_path: "samples/b.docx",
        expected_issues: {},
        uploaded_by: "admin",
        uploaded_at: new Date("2026-05-31T02:03:04Z"),
      },
    ]);

    expect(data.rows.map((row) => row.id)).toEqual(["sample-1", "sample-2"]);
    expect(data.categories).toEqual([{ name: "contract", count: 2 }]);
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/admin/samples/samplesPageModel.test.ts`

Expected: FAIL because `./samplesPageModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/admin/samples/samplesPageModel.ts` with the functions covered by the test, then simplify `app/admin/samples/page.tsx` to call `buildSamplesPageData(samples)`.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/admin/samples/samplesPageModel.test.ts
npm test -- components/admin/samplesPanelModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the sample page split and latest verification counts.
