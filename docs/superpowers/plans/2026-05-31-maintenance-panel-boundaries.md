# Maintenance Panel Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `components/admin/MaintenancePanel.tsx` by extracting maintenance action contracts, confirmation/log helpers, and focused action/log views while preserving the existing two-step destructive confirmation flow.

**Architecture:** Keep SWR, fetch execution, `confirm`/`prompt`, and state mutation in `MaintenancePanel.tsx`. Move action definitions and deterministic decisions into `maintenanceModel.ts` with tests, then move action-list and log rendering into focused components.

**Tech Stack:** React client components, SWR, Vitest.

---

### Task 1: Model Helpers And Tests

**Files:**
- Create: `components/admin/maintenanceTypes.ts`
- Create: `components/admin/maintenanceModel.ts`
- Create: `components/admin/maintenanceModel.test.ts`
- Modify: `components/admin/MaintenancePanel.tsx`

- [x] **Step 1: Add target tests**

Cover:

```ts
expect(clampMaintenanceDays("0")).toBe(1);
expect(clampMaintenanceDays("999")).toBe(365);
expect(clampMaintenanceDays("bad")).toBe(30);
expect(getCandidateCount(candidates, MAINTENANCE_ACTIONS[0])).toBe(7);
expect(buildNoCandidateLogMessage(MAINTENANCE_ACTIONS[0])).toBe("清理过期文档:没有需要处理的");
expect(buildCancelLogMessage(MAINTENANCE_ACTIONS[1])).toBe("清理 AI 通话记录(彻底删,不可恢复):已取消(二次确认未通过)");
expect(buildSuccessLogMessage(MAINTENANCE_ACTIONS[2], 3)).toContain("已处理 3 条");
expect(buildFailureLogMessage(MAINTENANCE_ACTIONS[2], new Error("db down"))).toContain("失败:db down");
expect(buildMaintenanceRequestBody(MAINTENANCE_ACTIONS[3], 30)).toEqual({ action: "gc_orphan_solutions", days: 30, confirm: true });
```

- [x] **Step 2: Run target test and confirm it fails**

Run: `npm test -- components/admin/maintenanceModel.test.ts`

Expected: fail because helper modules do not exist.

- [x] **Step 3: Create types and model module**

Export:
- `MaintenanceCandidates`
- `MaintenanceCandidatesResponse`
- `MaintenanceAction`
- `MaintenanceLogEntry`
- `MAINTENANCE_ACTIONS`
- `clampMaintenanceDays`
- `getCandidateCount`
- `buildOverviewConfirmMessage`
- `buildSecondConfirmMessage`
- `buildNoCandidateLogMessage`
- `buildCancelLogMessage`
- `buildSuccessLogMessage`
- `buildFailureLogMessage`
- `buildMaintenanceRequestBody`
- `prependMaintenanceLog`

- [x] **Step 4: Run target test**

Run: `npm test -- components/admin/maintenanceModel.test.ts`

Expected: pass.

### Task 2: UI Boundaries

**Files:**
- Create: `components/admin/MaintenanceActionList.tsx`
- Create: `components/admin/MaintenanceLogView.tsx`
- Modify: `components/admin/MaintenancePanel.tsx`

- [x] **Step 1: Extract action list**

Move the action card grid into `MaintenanceActionList.tsx`. It receives `actions`, `candidates`, `running`, and `onRun`.

- [x] **Step 2: Extract log view**

Move the operation log rendering into `MaintenanceLogView.tsx`. It receives `logs`.

- [x] **Step 3: Wire main panel**

Update `MaintenancePanel.tsx` to import model helpers and extracted views. Keep only SWR, local state, `run`, and page header in the main file.

### Task 3: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [x] **Step 1: Run target test**

Run: `npm test -- components/admin/maintenanceModel.test.ts`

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

Add Phase 5i to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `components/admin/MaintenancePanel.tsx`.

No commit: the user explicitly requested no commit in this thread.
