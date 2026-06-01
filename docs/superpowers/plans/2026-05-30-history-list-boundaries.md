# History List Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `app/HistoryList.tsx` by extracting shared history-list contracts, pure view helpers, and the case chip component without changing list behavior.

**Architecture:** Keep SWR state, delete behavior, compare selection, and table composition in `HistoryList.tsx`. Move deterministic data/view helpers into `historyListModel.ts` with focused tests, and move the archived-case chip into `HistoryCaseCell.tsx` so the table file owns orchestration rather than every display detail.

**Tech Stack:** Next.js App Router, React client components, SWR, Vitest.

---

### Task 1: Model Helpers And Tests

**Files:**
- Create: `app/historyListModel.ts`
- Create: `app/historyListModel.test.ts`
- Modify: `lib/platform/historyMapper.ts`
- Modify: `app/HistoryList.tsx`

- [ ] **Step 1: Add model helper tests**

Create tests for these concrete behaviors:

```ts
expect(filterHistoryRunsByStatus(runs, undefined).map((run) => run.runId)).toEqual(["a", "b"]);
expect(filterHistoryRunsByStatus(runs, "completed").map((run) => run.runId)).toEqual(["a"]);
expect(formatHistoryRelativeTime("2026-05-30T10:00:30.000Z", Date.parse("2026-05-30T10:01:00.000Z"))).toBe("刚刚");
expect(formatHistoryRelativeTime("2026-05-30T09:30:00.000Z", Date.parse("2026-05-30T10:00:00.000Z"))).toBe("30 分钟前");
expect(historyBadgeClass("completed")).toBe("ok");
expect(historyAtTagClass("failed")).toBe("at-tag at-tag-fail");
expect(buildCaseByRunId([{ runId: "a" }, { runId: null }] as MyCasesItem[]).get("a")).toBeDefined();
```

- [ ] **Step 2: Run target test and confirm it fails**

Run: `npm test -- app/historyListModel.test.ts`

Expected: fail because `historyListModel.ts` does not exist yet.

- [ ] **Step 3: Create minimal model module**

Export:
- `HistoryStatus`
- `HistoryRun`
- `HistoryListProps`
- `MyCasesItem`
- `MyCasesResp`
- `CASES_LIMIT`
- `STATUS_LBL`
- `CASE_OUTCOME_LBL`
- `CASE_OUTCOME_COLOR`
- `historyBadgeClass`
- `historyAtTagClass`
- `filterHistoryRunsByStatus`
- `buildCaseByRunId`
- `formatHistoryRelativeTime`

- [ ] **Step 4: Update imports**

Change `lib/platform/historyMapper.ts` to import `HistoryRun` from `@/app/historyListModel`.

Change `app/HistoryList.tsx` to import all extracted types/helpers from `./historyListModel`, and keep `export type { HistoryRun } from "./historyListModel";` so existing callers remain compatible.

- [ ] **Step 5: Run target test and confirm it passes**

Run: `npm test -- app/historyListModel.test.ts`

Expected: pass.

### Task 2: Case Cell Component

**Files:**
- Create: `app/HistoryCaseCell.tsx`
- Modify: `app/HistoryList.tsx`

- [ ] **Step 1: Extract `HistoryCaseCell`**

Move the existing `CaseCell` rendering into `HistoryCaseCell.tsx`. Keep the Link target `/detect/${run.runId}`, the `stopPropagation` click guard, the no-case dash behavior, the high-severity "未归档" behavior, and the paperclip solution marker.

- [ ] **Step 2: Update table usage**

Replace `<CaseCell ... />` with `<HistoryCaseCell ... />`.

- [ ] **Step 3: Remove now-unused imports/constants**

`HistoryList.tsx` should no longer own `MyCasesItem`, `MyCasesResp`, case outcome labels/colors, `badgeClass`, `atTagClass`, or `fmtRelative`.

### Task 3: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [ ] **Step 1: Run target test**

Run: `npm test -- app/historyListModel.test.ts`

Expected: pass.

- [ ] **Step 2: Run full tests**

Run: `npm test`

Expected: pass with the known skipped true-DB suites.

- [ ] **Step 3: Run production build**

Run: `npm run build`

Expected: pass; known warnings may remain (`pg-native`, `app/layout.tsx` custom font, Prisma static-generation warning).

- [ ] **Step 4: Run whitespace check**

Run: `git diff --check`

Expected: exit code 0. LF/CRLF warnings are acceptable on this Windows workspace.

- [ ] **Step 5: Update progress notes**

Add Phase 5f to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record the target test, full test/build results, and line movement for `app/HistoryList.tsx`.

No commit: the user explicitly requested no commit in this thread.
