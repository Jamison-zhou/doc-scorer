import { describe, expect, it } from "vitest";
import {
  buildHistoryInvalidLimitBody,
  buildHistoryNoStoreHeaders,
  buildHistoryQuery,
  buildHistoryRunsBody,
  parseHistoryLimitParam,
} from "./historyRouteModel";
import { historyRunSelect } from "@/lib/platform/historyMapper";

describe("history route model", () => {
  it("parses missing, empty, valid, and capped limits", () => {
    expect(parseHistoryLimitParam(null)).toEqual({ ok: true, limit: 100 });
    expect(parseHistoryLimitParam("")).toEqual({ ok: true, limit: 100 });
    expect(parseHistoryLimitParam("10")).toEqual({ ok: true, limit: 10 });
    expect(parseHistoryLimitParam("500")).toEqual({ ok: true, limit: 100 });
  });

  it("returns invalid input for non-positive or non-numeric limits", () => {
    expect(parseHistoryLimitParam("0")).toEqual({
      ok: false,
      status: 400,
      body: buildHistoryInvalidLimitBody(),
    });
    expect(parseHistoryLimitParam("bad")).toEqual({
      ok: false,
      status: 400,
      body: buildHistoryInvalidLimitBody(),
    });
  });

  it("builds the history query", () => {
    expect(buildHistoryQuery("user_1", 10)).toEqual({
      where: { user_id: "user_1", file: { deleted_at: null } },
      orderBy: { file: { uploaded_at: "desc" } },
      take: 10,
      select: historyRunSelect,
    });
  });

  it("builds no-store headers", () => {
    expect(buildHistoryNoStoreHeaders()).toEqual({ "Cache-Control": "no-store" });
  });

  it("maps raw runs into the response body", () => {
    expect(buildHistoryRunsBody([{
      id: "run_1",
      status: "completed",
      project_name: "项目 A",
      high_count: 1,
      mid_count: 2,
      low_count: 3,
      total_issues: 6,
      version_number: 2,
      verification_report: null,
      adoption_rate: 0.5,
      prev_run_id: "run_0",
      force_full_review: false,
      score: 88,
      grade: "B",
      file: { filename: "需求.docx", uploaded_at: new Date("2026-05-31T00:00:00.000Z") },
    }])).toEqual({
      runs: [{
        runId: "run_1",
        projectName: "项目 A",
        status: "completed",
        uploadedAt: "2026-05-31T00:00:00.000Z",
        severity: { high: 1, mid: 2, low: 3 },
        totalIssues: 6,
        versionNumber: 2,
        mode: "baseline",
        adoptionRate: 0.5,
        prevRunId: "run_0",
        forceFullReview: false,
        verifyStats: null,
        score: 88,
        grade: "B",
      }],
    });
  });
});

