import { describe, expect, it } from "vitest";
import {
  buildReportCompletedIso,
  buildSolutionAttachInitialCase,
  canUseCompareRun,
  getReportPageMode,
  isReportProgressStatus,
  normalizeCompareWithParam,
  selectEffectiveCompareId,
} from "./reportPageModel";

describe("reportPageModel", () => {
  it("normalizes compareWith search params and ignores self-compare values", () => {
    expect(normalizeCompareWithParam(" prev-run ", "current-run")).toBe("prev-run");
    expect(normalizeCompareWithParam("current-run", "current-run")).toBeNull();
    expect(normalizeCompareWithParam(["a"], "current-run")).toBeNull();
    expect(normalizeCompareWithParam(undefined, "current-run")).toBeNull();
    expect(normalizeCompareWithParam("   ", "current-run")).toBeNull();
  });

  it("selects explicit compare ids before safe previous-run fallbacks", () => {
    expect(selectEffectiveCompareId({ explicitCompareId: "explicit", prevRunId: "prev", currentRunId: "current" })).toBe("explicit");
    expect(selectEffectiveCompareId({ explicitCompareId: null, prevRunId: "prev", currentRunId: "current" })).toBe("prev");
    expect(selectEffectiveCompareId({ explicitCompareId: null, prevRunId: "current", currentRunId: "current" })).toBeNull();
    expect(selectEffectiveCompareId({ explicitCompareId: null, prevRunId: null, currentRunId: "current" })).toBeNull();
  });

  it("accepts compare runs only when completed, report-backed, and visible to the viewer", () => {
    const compareRun = { user_id: "u1", status: "completed", detection_report: { ok: true } };
    expect(canUseCompareRun(compareRun, { viewerUserId: "u1", isAdmin: false })).toBe(true);
    expect(canUseCompareRun(compareRun, { viewerUserId: "other", isAdmin: true })).toBe(true);
    expect(canUseCompareRun(compareRun, { viewerUserId: "other", isAdmin: false })).toBe(false);
    expect(canUseCompareRun({ ...compareRun, status: "running" }, { viewerUserId: "u1", isAdmin: false })).toBe(false);
    expect(canUseCompareRun({ ...compareRun, detection_report: null }, { viewerUserId: "u1", isAdmin: false })).toBe(false);
    expect(canUseCompareRun(null, { viewerUserId: "u1", isAdmin: true })).toBe(false);
  });

  it("decides the report page rendering mode from run status and available reports", () => {
    expect(getReportPageMode({ status: "queued", hasVerificationReport: false, hasDetectionReport: false })).toBe("progress");
    expect(getReportPageMode({ status: "running", hasVerificationReport: false, hasDetectionReport: false })).toBe("progress");
    expect(getReportPageMode({ status: "failed", hasVerificationReport: false, hasDetectionReport: false })).toBe("failed");
    expect(getReportPageMode({ status: "completed", hasVerificationReport: true, hasDetectionReport: true })).toBe("verification");
    expect(getReportPageMode({ status: "completed", hasVerificationReport: false, hasDetectionReport: false })).toBe("missing-report");
    expect(getReportPageMode({ status: "completed", hasVerificationReport: false, hasDetectionReport: true })).toBe("report");
    expect(isReportProgressStatus("queued")).toBe(true);
    expect(isReportProgressStatus("running")).toBe(true);
    expect(isReportProgressStatus("failed")).toBe(false);
  });

  it("formats completed-at timestamps from completed or uploaded dates", () => {
    const uploadedAt = new Date("2026-05-30T10:00:00+08:00");
    const completedAt = new Date("2026-05-31T10:00:00+08:00");
    expect(buildReportCompletedIso(completedAt, uploadedAt)).toBe(completedAt.toISOString());
    expect(buildReportCompletedIso(null, uploadedAt)).toBe(uploadedAt.toISOString());
  });

  it("maps the first linked case into solution attach initial state", () => {
    expect(buildSolutionAttachInitialCase([])).toBeNull();
    expect(buildSolutionAttachInitialCase([
      {
        id: "case-1",
        outcome: "pending",
        solution: {
          id: "solution-1",
          title: "标准模块",
          source: "curated",
          file: { filename: "solution.docx" },
        },
      },
    ])).toEqual({
      id: "case-1",
      outcome: "pending",
      solution: {
        id: "solution-1",
        title: "标准模块",
        source: "curated",
        filename: "solution.docx",
      },
    });
    expect(buildSolutionAttachInitialCase([
      { id: "case-2", outcome: "unresolved", solution: null },
    ])).toEqual({ id: "case-2", outcome: "unresolved", solution: null });
  });
});
