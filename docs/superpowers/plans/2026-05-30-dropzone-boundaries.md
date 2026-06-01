# Dropzone Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `app/Dropzone.tsx` by extracting upload constants, validation/error helpers, and focused status/dialog views without changing the upload, preflight, polling, or routing behavior.

**Architecture:** Keep orchestration in `Dropzone.tsx`: file input events, preflight request, upload request, polling effect, router navigation, and state transitions. Move deterministic helpers into `dropzoneModel.ts` with Vitest coverage, and move static/controlled UI views into `DropzoneStatusViews.tsx` so the main component reads as workflow rather than every visual state.

**Tech Stack:** Next.js App Router, React client components, Vitest, native `fetch`/`FormData`.

---

### Task 1: Model Helpers And Tests

**Files:**
- Create: `app/dropzoneModel.ts`
- Create: `app/dropzoneModel.test.ts`
- Modify: `app/Dropzone.tsx`

- [ ] **Step 1: Add target tests**

Cover these concrete behaviors:

```ts
expect(formatBytes(512)).toBe("512 B");
expect(formatBytes(1536)).toBe("1.5 KB");
expect(formatBytes(10 * 1024 * 1024)).toBe("10.00 MB");
expect(validateDocxFile({ name: "需求.docx", size: 1024 })).toBeNull();
expect(validateDocxFile({ name: "需求.pdf", size: 1024 })).toBe("只支持 .docx 文件");
expect(validateDocxFile({ name: "需求.docx", size: MAX_BYTES + 1 })).toBe("文件超过 10.00 MB 上限(当前 10.00 MB)");
expect(mapApiError({ error: "QUOTA_EXCEEDED", used: 3, limit: 3 })).toBe("今日检测配额已用完(3 / 3),次日 0 点重置");
expect(mapApiError({ error: "FILE_TOO_LARGE", maxBytes: 1024 })).toBe("文件超过 1.0 KB");
expect(getActiveFile({ kind: "idle" })).toBeNull();
expect(isUploadingPhase({ kind: "uploading", file: fakeFile })).toBe(true);
```

- [ ] **Step 2: Run target test and confirm it fails**

Run: `npm test -- app/dropzoneModel.test.ts`

Expected: fail because `dropzoneModel.ts` does not exist yet.

- [ ] **Step 3: Create model module**

Export:
- `MAX_BYTES`
- `ACCEPT`
- `POLL_INTERVAL_MS`
- `DropzonePhase`
- `DropzoneProps`
- `STATUS_TEXT`
- `formatBytes`
- `mapApiError`
- `validateDocxFile`
- `getActiveFile`
- `isUploadingPhase`

- [ ] **Step 4: Update `Dropzone.tsx`**

Remove inline constants/types/helper functions and import them from `./dropzoneModel`.

- [ ] **Step 5: Run target test**

Run: `npm test -- app/dropzoneModel.test.ts`

Expected: pass.

### Task 2: Status Views

**Files:**
- Create: `app/DropzoneStatusViews.tsx`
- Modify: `app/Dropzone.tsx`

- [ ] **Step 1: Extract presentational views**

Move these controlled views into `DropzoneStatusViews.tsx`:
- `DropzoneSpinner`
- `DropzonePreflightView`
- `DropzoneProgressView`
- `DropzoneFailedView`
- `DropzoneRevisionBanner`
- `DropzoneLargeChangeDialog`
- `UploadIcon`
- `DocIcon`

- [ ] **Step 2: Wire imports**

Replace duplicated JSX blocks in `Dropzone.tsx` with the extracted components while preserving labels, button text, callback behavior, and ARIA roles.

- [ ] **Step 3: Keep behavior local**

Leave `selectFile`, `startUpload`, `doUpload`, `useEffect` polling, and `reset` in `Dropzone.tsx`.

### Task 3: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [ ] **Step 1: Run target test**

Run: `npm test -- app/dropzoneModel.test.ts`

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

Add Phase 5g to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `app/Dropzone.tsx`.

No commit: the user explicitly requested no commit in this thread.
