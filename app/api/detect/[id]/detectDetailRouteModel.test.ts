import { describe, expect, it } from "vitest";
import {
  buildDetectRunResponseBody,
  getDetectDeleteBlocker,
  getDetectRunAccessBlocker,
} from "./detectDetailRouteModel";

function run(overrides: Record<string, unknown> = {}) {
  return {
    id: "run-1",
    user_id: "owner",
    status: "completed",
    stage: "llm",
    started_at: new Date("2026-05-31T01:02:03Z"),
    completed_at: new Date("2026-05-31T01:03:04Z"),
    total_issues: 7,
    high_count: 1,
    mid_count: 2,
    low_count: 4,
    llm_calls: 3,
    total_tokens_input: 1000,
    total_tokens_output: 200,
    detection_report: { project_name: "Project A" },
    error_message: null,
    file: { filename: "source.docx" },
    ...overrides,
  };
}

describe("detectDetailRouteModel", () => {
  it("returns access blockers for non-owner non-admin users", () => {
    expect(
      getDetectRunAccessBlocker({
        run: { user_id: "owner" },
        userId: "intruder",
        role: "presales",
      })?.body.error,
    ).toBe("FORBIDDEN");

    expect(
      getDetectRunAccessBlocker({
        run: { user_id: "owner" },
        userId: "admin",
        role: "admin",
      }),
    ).toBeNull();
  });

  it("keeps delete ownership stricter than read access", () => {
    expect(getDetectDeleteBlocker({ run: { user_id: "owner" }, userId: "owner" })).toBeNull();
    expect(
      getDetectDeleteBlocker({ run: { user_id: "owner" }, userId: "admin" })?.body.error,
    ).toBe("FORBIDDEN");
  });

  it("maps queued and running runs without reports", () => {
    expect(buildDetectRunResponseBody(run({ status: "queued" }))).toEqual({
      runId: "run-1",
      status: "queued",
      filename: "source.docx",
      stage: "llm",
    });

    expect(buildDetectRunResponseBody(run({ status: "running" }))).toEqual({
      runId: "run-1",
      status: "running",
      filename: "source.docx",
      started_at: "2026-05-31T01:02:03.000Z",
      stage: "llm",
    });
  });

  it("maps completed runs with severity, tokens, and report", () => {
    expect(
      buildDetectRunResponseBody(
        run({
          high_count: null,
          mid_count: null,
          low_count: null,
          total_issues: null,
          llm_calls: null,
          total_tokens_input: null,
          total_tokens_output: null,
        }),
      ),
    ).toEqual({
      runId: "run-1",
      status: "completed",
      filename: "source.docx",
      started_at: "2026-05-31T01:02:03.000Z",
      completed_at: "2026-05-31T01:03:04.000Z",
      total_issues: 0,
      severity: { high: 0, mid: 0, low: 0 },
      llm_calls: 0,
      total_tokens_input: 0,
      total_tokens_output: 0,
      report: { project_name: "Project A" },
    });
  });

  it("maps failed and unknown statuses", () => {
    expect(
      buildDetectRunResponseBody(
        run({ status: "failed", error_message: null, completed_at: null }),
      ),
    ).toEqual({
      runId: "run-1",
      status: "failed",
      filename: "source.docx",
      completed_at: null,
      error_message: "(no error message)",
    });

    expect(buildDetectRunResponseBody(run({ status: "cancelled" }))).toEqual({
      runId: "run-1",
      status: "cancelled",
      filename: "source.docx",
    });
  });
});
