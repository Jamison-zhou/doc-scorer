import { describe, expect, it } from "vitest";
import {
  buildFeedbackSuccessBody,
  buildIssueFeedbackUpsertArgs,
  getFeedbackRunBlocker,
  issueExistsInReport,
  parseFeedbackBody,
} from "./feedbackRouteModel";

const report = {
  global_warnings: [{ id: "g1" }],
  requirement_groups: [
    { issues: [{ id: "x1" }, { id: "x2" }] },
    { issues: [{ id: "x3" }] },
  ],
};

describe("feedbackRouteModel", () => {
  it("validates feedback request bodies", () => {
    expect(parseFeedbackBody({ issue_id: "x1", is_false_positive: true })).toEqual({
      success: true,
      data: { issue_id: "x1", is_false_positive: true },
    });

    const invalid = parseFeedbackBody({ is_false_positive: true });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.body.error).toBe("INVALID_BODY");
      expect(invalid.body.details.fieldErrors.issue_id).toBeDefined();
    }
  });

  it("finds issue ids in warnings and requirement groups", () => {
    expect(issueExistsInReport(report, "g1")).toBe(true);
    expect(issueExistsInReport(report, "x2")).toBe(true);
    expect(issueExistsInReport(report, "missing")).toBe(false);
    expect(issueExistsInReport(null, "x1")).toBe(false);
  });

  it("returns blockers for forbidden or not-ready runs", () => {
    expect(
      getFeedbackRunBlocker({
        run: { user_id: "owner", status: "completed" },
        userId: "intruder",
        role: "presales",
      })?.body.error,
    ).toBe("FORBIDDEN");

    expect(
      getFeedbackRunBlocker({
        run: { user_id: "owner", status: "queued" },
        userId: "owner",
        role: "presales",
      }),
    ).toMatchObject({ status: 409, body: { error: "REPORT_NOT_READY", status: "queued" } });

    expect(
      getFeedbackRunBlocker({
        run: { user_id: "owner", status: "completed" },
        userId: "admin",
        role: "admin",
      }),
    ).toBeNull();
  });

  it("builds issue feedback upsert args", () => {
    expect(
      buildIssueFeedbackUpsertArgs({
        runId: "run-1",
        issueId: "x1",
        userId: "user-1",
        isFalsePositive: true,
        note: undefined,
      }),
    ).toEqual({
      where: {
        run_id_issue_id_user_id: {
          run_id: "run-1",
          issue_id: "x1",
          user_id: "user-1",
        },
      },
      update: { is_false_positive: true, note: null },
      create: {
        run_id: "run-1",
        issue_id: "x1",
        user_id: "user-1",
        is_false_positive: true,
        note: null,
      },
    });
  });

  it("maps feedback records to response bodies", () => {
    expect(
      buildFeedbackSuccessBody({
        id: "fb-1",
        is_false_positive: false,
        created_at: new Date("2026-05-31T01:02:03Z"),
      }),
    ).toEqual({
      feedbackId: "fb-1",
      isFalsePositive: false,
      createdAt: "2026-05-31T01:02:03.000Z",
    });
  });
});
