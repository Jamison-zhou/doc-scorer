import { describe, expect, it } from "vitest";
import {
  buildPatternCandidateDeleteBody,
  buildPatternCandidateInvalidInputBody,
  buildPatternCandidateNotFoundBody,
  buildPatternCandidateReviewUpdateData,
  buildPatternCandidateUpdateBody,
  parsePatternCandidatePatchStatus,
  serializePatternCandidateDetail,
} from "./patternCandidateDetailRouteModel";

describe("pattern candidate detail route model", () => {
  it("serializes candidate dates for detail responses", () => {
    const candidate = {
      id: "pc1",
      name: "支付集成",
      created_at: new Date("2026-05-01T00:00:00.000Z"),
      updated_at: new Date("2026-05-02T00:00:00.000Z"),
      reviewed_at: null,
    };

    expect(serializePatternCandidateDetail(candidate)).toEqual({
      ...candidate,
      created_at: "2026-05-01T00:00:00.000Z",
      updated_at: "2026-05-02T00:00:00.000Z",
      reviewed_at: null,
    });
    expect(
      serializePatternCandidateDetail({
        ...candidate,
        reviewed_at: new Date("2026-05-03T00:00:00.000Z"),
      }).reviewed_at,
    ).toBe("2026-05-03T00:00:00.000Z");
  });

  it("validates PATCH statuses and returns a stable error message", () => {
    expect(parsePatternCandidatePatchStatus({ status: "rejected" })).toEqual({
      ok: true,
      status: "rejected",
    });
    expect(parsePatternCandidatePatchStatus({ status: "pending" })).toEqual({
      ok: true,
      status: "pending",
    });
    expect(parsePatternCandidatePatchStatus({ status: "promoted" })).toEqual({
      ok: false,
      body: buildPatternCandidateInvalidInputBody("status must be 'rejected' or 'pending'; use /promote to promote"),
    });
  });

  it("builds review update payloads and update responses", () => {
    const reviewedAt = new Date("2026-05-03T00:00:00.000Z");

    expect(buildPatternCandidateReviewUpdateData("pending", "user-1", reviewedAt)).toEqual({
      status: "pending",
      reviewer_id: "user-1",
      reviewed_at: reviewedAt,
    });
    expect(
      buildPatternCandidateUpdateBody({
        id: "pc1",
        status: "pending",
        reviewed_at: reviewedAt,
      }),
    ).toEqual({
      ok: true,
      candidate: {
        id: "pc1",
        status: "pending",
        reviewed_at: "2026-05-03T00:00:00.000Z",
      },
    });
  });

  it("builds small error and success bodies", () => {
    expect(buildPatternCandidateInvalidInputBody("body must be JSON")).toEqual({
      error: "INVALID_INPUT",
      message: "body must be JSON",
    });
    expect(buildPatternCandidateNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildPatternCandidateDeleteBody()).toEqual({ ok: true });
  });
});
