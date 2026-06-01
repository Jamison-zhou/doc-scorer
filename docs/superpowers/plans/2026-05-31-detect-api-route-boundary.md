# Detect API Route Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure upload/history helper logic out of `app/api/detect/route.ts` so the route keeps only authentication, persistence, storage, and queue side effects.

**Architecture:** Add a sibling `detectRouteModel.ts` with deterministic helpers for upload limits, docx acceptance, form options, quota payloads, run creation data, and GET history response shaping. Keep existing integration tests as route-level safety, and add direct unit tests for the extracted helpers before wiring the route to them.

**Tech Stack:** Next.js route handlers, TypeScript, Vitest.

---

### Task 1: Pure Detect Route Model

**Files:**
- Create: `app/api/detect/detectRouteModel.test.ts`
- Create: `app/api/detect/detectRouteModel.ts`
- Modify: `app/api/detect/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/detect/detectRouteModel.test.ts` covering these helpers:

```ts
import { describe, expect, it } from "vitest";
import {
  buildDetectionRunData,
  buildQuotaExceededBody,
  DOCX_MIME,
  formatFileId,
  isSupportedDocxFile,
  parseDetectHistoryLimit,
  readMaxUploadBytes,
  readUploadOptions,
  toDetectHistoryItem,
} from "./detectRouteModel";

describe("detectRouteModel", () => {
  it("normalizes upload limits and file ids", () => {
    expect(readMaxUploadBytes(undefined)).toBe(10 * 1024 * 1024);
    expect(readMaxUploadBytes("2048")).toBe(2048);
    expect(readMaxUploadBytes("-1")).toBe(10 * 1024 * 1024);
    expect(formatFileId("11111111-2222-3333-4444-555555555555")).toBe(
      "11111111222233334444555555555555",
    );
  });

  it("accepts docx files by mime or extension", () => {
    expect(isSupportedDocxFile({ type: DOCX_MIME, name: "需求.bin" })).toBe(true);
    expect(isSupportedDocxFile({ type: "", name: "需求.DOCX" })).toBe(true);
    expect(isSupportedDocxFile({ type: "application/pdf", name: "需求.pdf" })).toBe(false);
  });

  it("reads upload options from form data", () => {
    const form = new FormData();
    form.set("force_full_review", "true");
    form.set("prev_run_id", "run-1");

    expect(readUploadOptions(form)).toEqual({
      forceFullReview: true,
      requestedPrevRunId: "run-1",
    });

    const empty = new FormData();
    expect(readUploadOptions(empty)).toEqual({
      forceFullReview: false,
      requestedPrevRunId: null,
    });
  });

  it("builds quota and create-run payloads", () => {
    expect(
      buildQuotaExceededBody({
        used: 100,
        limit: 100,
        resetAt: new Date("2026-05-31T00:00:00Z"),
      }),
    ).toMatchObject({
      error: "QUOTA_EXCEEDED",
      used: 100,
      limit: 100,
      resetAt: "2026-05-31T00:00:00.000Z",
    });

    expect(
      buildDetectionRunData({
        userId: "user-1",
        fileId: "file-1",
        explicitPrevRunId: "prev-1",
        forceFullReview: true,
      }),
    ).toEqual({
      user_id: "user-1",
      file_id: "file-1",
      status: "queued",
      prev_run_id: "prev-1",
      force_full_review: true,
    });
  });

  it("parses GET limits and maps history rows", () => {
    expect(parseDetectHistoryLimit(null)).toBe(10);
    expect(parseDetectHistoryLimit("0")).toBe(1);
    expect(parseDetectHistoryLimit("99")).toBe(50);
    expect(parseDetectHistoryLimit("bad")).toBe(10);

    expect(
      toDetectHistoryItem({
        id: "run-1",
        status: "completed",
        detection_report: { project_name: "项目 A" },
        high_count: 2,
        mid_count: 3,
        low_count: 4,
        total_issues: 9,
        file: {
          filename: "需求.docx",
          uploaded_at: new Date("2026-05-31T01:02:03Z"),
        },
      }),
    ).toEqual({
      runId: "run-1",
      projectName: "项目 A",
      status: "completed",
      uploadedAt: "2026-05-31T01:02:03.000Z",
      severity: { high: 2, mid: 3, low: 4 },
      totalIssues: 9,
    });
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/detect/detectRouteModel.test.ts`

Expected: FAIL because `./detectRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/detect/detectRouteModel.ts` with the exported helpers from the test, then import and use them in `app/api/detect/route.ts`.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/detect/detectRouteModel.test.ts
npm test -- tests/integration/p3_detect_post.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the route split and latest verification counts.
