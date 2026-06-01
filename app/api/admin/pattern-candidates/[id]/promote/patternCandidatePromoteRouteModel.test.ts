import { describe, expect, it } from "vitest";
import {
  buildPatternCandidateAlreadyPromotedBody,
  buildPatternCandidateNameConflictBody,
  buildPatternCandidateNotFoundBody,
  buildPatternCandidatePromoteUpdateData,
  buildPatternCandidatePromotionSuccessBody,
  buildStandardModuleCreateData,
  getPatternCandidatePromotedBy,
} from "./patternCandidatePromoteRouteModel";

describe("pattern candidate promote route model", () => {
  it("builds small response bodies", () => {
    expect(buildPatternCandidateNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildPatternCandidateAlreadyPromotedBody("module-1")).toEqual({
      error: "ALREADY_PROMOTED",
      module_id: "module-1",
    });
    expect(buildPatternCandidateNameConflictBody("Payment", "module-2")).toEqual({
      error: "NAME_CONFLICT",
      message: "已存在同名标准模块: Payment",
      module_id: "module-2",
    });
    expect(buildPatternCandidatePromotionSuccessBody("module-3")).toEqual({
      ok: true,
      module_id: "module-3",
    });
  });

  it("prefers reviewer email when deriving promoted_by", () => {
    expect(getPatternCandidatePromotedBy({ id: "user-1", email: "admin@example.com" })).toBe("admin@example.com");
    expect(getPatternCandidatePromotedBy({ id: "user-1", email: null })).toBe("user-1");
  });

  it("builds standard module create data from candidate content", () => {
    expect(
      buildStandardModuleCreateData(
        {
          name: "Payment",
          content: "# Payment",
        },
        "admin@example.com",
      ),
    ).toEqual({
      name: "Payment",
      version: "v1.0",
      description: "Payment",
      content: "# Payment",
      is_active: true,
      promoted_by: "admin@example.com",
    });
  });

  it("builds candidate update data with reviewer and reviewed date", () => {
    const reviewedAt = new Date("2026-05-31T00:00:00.000Z");

    expect(buildPatternCandidatePromoteUpdateData("module-1", "user-1", reviewedAt)).toEqual({
      status: "promoted",
      promoted_to: "module-1",
      reviewer_id: "user-1",
      reviewed_at: reviewedAt,
    });
  });
});
