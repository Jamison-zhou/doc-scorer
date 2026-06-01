import { describe, expect, it } from "vitest";
import {
  buildRerunCreateData,
  buildRerunEnqueueErrorBody,
  buildRerunFileGoneBody,
  buildRerunForbiddenBody,
  buildRerunNotFoundBody,
  buildRerunQueuePayload,
  buildRerunQuotaExceededBody,
  buildRerunSuccessBody,
  buildRerunUnauthorizedBody,
  canAccessRunRerun,
} from "./runRerunRouteModel";

describe("run rerun route model", () => {
  const source = {
    id: "run-source",
    user_id: "user-1",
    file_id: "file-1",
  };

  it("checks owner/admin access", () => {
    expect(canAccessRunRerun(source, { id: "user-1", role: "user" })).toBe(true);
    expect(canAccessRunRerun(source, { id: "admin-1", role: "admin" })).toBe(true);
    expect(canAccessRunRerun(source, { id: "user-2", role: "user" })).toBe(false);
  });

  it("builds common error bodies", () => {
    expect(buildRerunUnauthorizedBody()).toEqual({ error: "UNAUTHORIZED" });
    expect(buildRerunNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildRerunForbiddenBody()).toEqual({ error: "FORBIDDEN" });
  });

  it("builds mode-specific file and enqueue error bodies", () => {
    expect(buildRerunFileGoneBody("rerun")).toEqual({
      error: "FILE_GONE",
      message: "原文件已不存在,无法 rerun",
    });
    expect(buildRerunFileGoneBody("baseline")).toEqual({
      error: "FILE_GONE",
      message: "原文件已不存在，无法重新评审",
    });
    expect(buildRerunEnqueueErrorBody("rerun", "run-new")).toEqual({
      error: "INTERNAL_ERROR",
      message: "服务异常,请稍后重试",
      newRunId: "run-new",
    });
    expect(buildRerunEnqueueErrorBody("baseline", "run-new")).toEqual({
      error: "INTERNAL_ERROR",
      message: "服务异常，请稍后重试",
      runId: "run-new",
    });
  });

  it("maps quota responses with ISO reset timestamps", () => {
    expect(
      buildRerunQuotaExceededBody({
        used: 10,
        limit: 10,
        resetAt: new Date("2026-05-31T00:00:00.000Z"),
      }),
    ).toEqual({
      error: "QUOTA_EXCEEDED",
      message: "今日检测配额已用完",
      used: 10,
      limit: 10,
      resetAt: "2026-05-31T00:00:00.000Z",
    });
  });

  it("builds create data and queue payloads for rerun modes", () => {
    expect(buildRerunCreateData(source, "rerun")).toEqual({
      user_id: "user-1",
      file_id: "file-1",
      status: "queued",
    });
    expect(buildRerunCreateData(source, "baseline")).toEqual({
      user_id: "user-1",
      file_id: "file-1",
      status: "queued",
      prev_run_id: "run-source",
      force_full_review: true,
    });
    expect(buildRerunQueuePayload("run-new", source)).toEqual({
      runId: "run-new",
      userId: "user-1",
      fileId: "file-1",
    });
  });

  it("preserves mode-specific success body shapes", () => {
    expect(buildRerunSuccessBody("rerun", "run-new")).toEqual({
      ok: true,
      newRunId: "run-new",
    });
    expect(buildRerunSuccessBody("baseline", "run-new")).toEqual({
      runId: "run-new",
    });
  });
});
