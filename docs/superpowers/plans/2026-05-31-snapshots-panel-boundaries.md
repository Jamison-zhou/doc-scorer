# Snapshots Panel Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `components/admin/SnapshotsPanel.tsx` by extracting snapshot contracts, display helpers, timeline rendering, empty state, and create-modal behavior while preserving delete confirmation and create flow.

**Architecture:** Keep SWR data loading, open/close state, delete API call, and mutate orchestration in `SnapshotsPanel.tsx`. Move deterministic labels/payloads/formatting into `snapshotsPanelModel.ts` with tests, shared types into `snapshotsPanelTypes.ts`, timeline rendering into `SnapshotsTimeline.tsx`, empty state into `SnapshotsEmptyState.tsx`, and creation form into `SnapshotCreateModal.tsx`.

**Tech Stack:** React client component, SWR, Vitest, existing admin CSS classes.

---

### Task 1: Snapshots Model Helpers And Tests

**Files:**
- Create: `components/admin/snapshotsPanelTypes.ts`
- Create: `components/admin/snapshotsPanelModel.ts`
- Create: `components/admin/snapshotsPanelModel.test.ts`

- [x] **Step 1: Add target tests**

Cover:

```ts
expect(formatSnapshotCreatedAt("2026-05-31T01:02:03.000Z")).toBe("2026-05-31 01:02");
expect(getSnapshotKindLabel({ is_auto: true })).toBe("自动");
expect(getSnapshotKindLabel({ is_auto: false })).toBe("手动");
expect(getSnapshotDotLabel({ is_auto: true })).toBe("A");
expect(getSnapshotDotLabel({ is_auto: false })).toBe("M");
expect(getSnapshotVersionSummary({ d1_terms: "v1", d2_rules: "v2" })).toBe("d1=v1  ·  d2=v2");
expect(getSnapshotVersionSummary({ long_detector_name: "1234567890".repeat(10) }).length).toBe(80);
expect(buildSnapshotDeleteMessage({ name: "基线" })).toBe("彻底删除快照「基线」?一旦删除无法恢复。");
expect(buildDefaultSnapshotName(new Date("2026-05-31T01:02:00.000Z"))).toBe("snap-2026-05-31-01-02");
expect(buildSnapshotCreatePayload("  基线  ", "  上线前  ")).toEqual({ name: "基线", note: "上线前" });
expect(buildSnapshotCreatePayload("基线", "   ")).toEqual({ name: "基线", note: undefined });
expect(getSnapshotErrorMessage(new Error("db down"))).toBe("db down");
expect(getSnapshotErrorMessage("bad")).toBe("失败");
```

- [x] **Step 2: Run target test and confirm it fails**

Run: `npm test -- components/admin/snapshotsPanelModel.test.ts`

Expected: fail because model modules do not exist.

- [x] **Step 3: Create types and model module**

Export:
- `Snapshot`
- `SnapshotsResponse`
- `SnapshotCreatePayload`
- `SnapshotKindInput`
- `formatSnapshotCreatedAt`
- `getSnapshotKindLabel`
- `getSnapshotDotLabel`
- `getSnapshotVersionSummary`
- `buildSnapshotDeleteMessage`
- `buildDefaultSnapshotName`
- `buildSnapshotCreatePayload`
- `getSnapshotErrorMessage`

- [x] **Step 4: Run target test**

Run: `npm test -- components/admin/snapshotsPanelModel.test.ts`

Expected: pass.

### Task 2: Snapshot Rendering Components

**Files:**
- Create: `components/admin/SnapshotsEmptyState.tsx`
- Create: `components/admin/SnapshotsTimeline.tsx`
- Create: `components/admin/SnapshotCreateModal.tsx`
- Modify: `components/admin/SnapshotsPanel.tsx`

- [x] **Step 1: Extract empty state**

Move the no-snapshots message into `SnapshotsEmptyState.tsx`.

- [x] **Step 2: Extract timeline**

Move timeline line, timeline dot, snapshot card, version summary, timestamp, and delete button rendering into `SnapshotsTimeline.tsx`. It receives `items` and `onDelete`.

- [x] **Step 3: Extract create modal**

Move modal state and save API call into `SnapshotCreateModal.tsx`. It receives `onClose` and `onSaved`.

- [x] **Step 4: Simplify main panel**

`SnapshotsPanel.tsx` should keep only:
- `"use client"`
- SWR loading
- create modal open state
- delete handler with confirmation
- page heading
- empty/timeline/modal composition
- re-export `Snapshot`

### Task 3: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [x] **Step 1: Run target test**

Run: `npm test -- components/admin/snapshotsPanelModel.test.ts`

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

Add Phase 5o to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `components/admin/SnapshotsPanel.tsx`.

No commit: the user explicitly requested no commit in this thread.
