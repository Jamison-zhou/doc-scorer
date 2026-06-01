import { describe, expect, it } from "vitest";
import {
  getConversionProjectName,
  getConversionRunBlocker,
  getConversionSourceText,
  parseConversionListParams,
  readConversionRunId,
  toConversionListItem,
} from "./conversionsRouteModel";

describe("conversionsRouteModel", () => {
  it("reads a trimmed run id from request bodies", () => {
    expect(readConversionRunId({ runId: " run-1 " })).toBe("run-1");
    expect(readConversionRunId({ runId: " " })).toBeNull();
    expect(readConversionRunId({ runId: 123 })).toBeNull();
    expect(readConversionRunId(null)).toBeNull();
  });

  it("returns blockers for runs that cannot be converted", () => {
    expect(
      getConversionRunBlocker({
        status: "queued",
        total_issues: 0,
        extracted_text: "x".repeat(80),
      })?.body.error,
    ).toBe("RUN_NOT_COMPLETED");

    expect(
      getConversionRunBlocker({
        status: "completed",
        total_issues: 2,
        extracted_text: "x".repeat(80),
      })?.body.error,
    ).toBe("RUN_HAS_ISSUES");

    expect(
      getConversionRunBlocker({
        status: "completed",
        total_issues: 0,
        extracted_text: "too short",
      })?.body.error,
    ).toBe("NO_SOURCE_TEXT");

    expect(
      getConversionRunBlocker({
        status: "completed",
        total_issues: null,
        extracted_text: "x".repeat(80),
      }),
    ).toBeNull();
  });

  it("derives source text and project names with fallbacks", () => {
    expect(getConversionSourceText({ extracted_text: null })).toBe("");
    expect(
      getConversionProjectName({
        project_name: "Run Project",
        detection_report: { project_name: "Report Project" },
      }),
    ).toBe("Run Project");
    expect(
      getConversionProjectName({
        project_name: null,
        detection_report: { project_name: "Report Project" },
      }),
    ).toBe("Report Project");
    expect(getConversionProjectName({ project_name: null, detection_report: null })).toBe(
      "(未知)",
    );
  });

  it("parses conversion list pagination", () => {
    expect(parseConversionListParams(new URL("http://localhost/api/admin/conversions"))).toEqual({
      page: 1,
      take: 20,
      skip: 0,
    });
    expect(
      parseConversionListParams(new URL("http://localhost/api/admin/conversions?page=3&take=5")),
    ).toEqual({ page: 3, take: 10, skip: 20 });
    expect(
      parseConversionListParams(new URL("http://localhost/api/admin/conversions?page=bad&take=100")),
    ).toEqual({ page: 1, take: 50, skip: 0 });
  });

  it("maps conversion records for API responses", () => {
    expect(
      toConversionListItem({
        id: "conv-1",
        run_id: "run-1",
        status: "completed",
        created_at: new Date("2026-05-31T01:02:03Z"),
        completed_at: new Date("2026-05-31T01:03:04Z"),
        error_message: null,
        user: { id: "user-1", name: "User", email: "u@example.com" },
        run: {
          project_name: "Project A",
          file: { filename: "source.docx" },
        },
      }),
    ).toEqual({
      id: "conv-1",
      run_id: "run-1",
      status: "completed",
      project_name: "Project A",
      filename: "source.docx",
      user: { id: "user-1", name: "User", email: "u@example.com" },
      created_at: "2026-05-31T01:02:03.000Z",
      completed_at: "2026-05-31T01:03:04.000Z",
      error_message: null,
    });
  });
});
