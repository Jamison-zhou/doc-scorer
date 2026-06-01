import { describe, expect, it } from "vitest";
import {
  buildRunDiffCurrentNotCompletedBody,
  buildRunDiffForbiddenBody,
  buildRunDiffNoPreviousBody,
  buildRunDiffNotFoundBody,
  buildRunDiffPreviousWhere,
  buildRunDiffResponseBody,
  buildRunDiffUnauthorizedBody,
  canAccessRunDiff,
  getRunDiffCurrentBlocker,
} from "./runDiffRouteModel";

describe("run diff route model", () => {
  const run = {
    id: "run-1",
    user_id: "user-1",
    file_id: "file-1",
    status: "completed",
    detection_report: { project_name: "A" },
    completed_at: new Date("2026-05-31T02:00:00.000Z"),
  };

  it("checks owner/admin access and builds stable error bodies", () => {
    expect(canAccessRunDiff(run, { id: "user-1", role: "presales" })).toBe(true);
    expect(canAccessRunDiff(run, { id: "admin-1", role: "admin" })).toBe(true);
    expect(canAccessRunDiff(run, { id: "user-2", role: "presales" })).toBe(false);
    expect(buildRunDiffUnauthorizedBody()).toEqual({ error: "UNAUTHORIZED" });
    expect(buildRunDiffNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildRunDiffForbiddenBody()).toEqual({ error: "FORBIDDEN" });
    expect(buildRunDiffCurrentNotCompletedBody()).toEqual({ error: "CURRENT_NOT_COMPLETED" });
  });

  it("detects current-run blockers", () => {
    expect(getRunDiffCurrentBlocker(run)).toBeNull();
    expect(getRunDiffCurrentBlocker({ ...run, status: "queued" })).toEqual({
      status: 400,
      body: buildRunDiffCurrentNotCompletedBody(),
    });
    expect(getRunDiffCurrentBlocker({ ...run, detection_report: null })).toEqual({
      status: 400,
      body: buildRunDiffCurrentNotCompletedBody(),
    });
  });

  it("builds previous-run query filters", () => {
    expect(buildRunDiffPreviousWhere(run)).toEqual({
      file_id: "file-1",
      user_id: "user-1",
      status: "completed",
      detection_report: { not: undefined },
      completed_at: { lt: new Date("2026-05-31T02:00:00.000Z"), not: null },
      id: { not: "run-1" },
    });
    expect(buildRunDiffPreviousWhere({ ...run, completed_at: null })).toEqual({
      file_id: "file-1",
      user_id: "user-1",
      status: "completed",
      detection_report: { not: undefined },
      completed_at: { lt: undefined, not: null },
      id: { not: "run-1" },
    });
  });

  it("builds no-previous and diff response bodies", () => {
    const diff = {
      added: ["D1"],
      removed: [],
      unchanged: ["D2"],
    };

    expect(buildRunDiffNoPreviousBody()).toEqual({ has_previous: false });
    expect(
      buildRunDiffResponseBody(
        {
          id: "run-0",
          completed_at: new Date("2026-05-31T01:00:00.000Z"),
        },
        diff,
      ),
    ).toEqual({
      has_previous: true,
      previous: {
        id: "run-0",
        completed_at: "2026-05-31T01:00:00.000Z",
      },
      diff,
    });
    expect(
      buildRunDiffResponseBody(
        {
          id: "run-0",
          completed_at: null,
        },
        diff,
      ).previous.completed_at,
    ).toBeNull();
  });
});
