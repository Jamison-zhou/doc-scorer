import { describe, it, expect } from "vitest";
import type { VerificationIssueResult } from "@/lib/domain/verificationTypes";
import {
  calculateAdoptionPct,
  fmtFull,
  getReviewSuggestionStats,
  gradeColor,
  sevLabel,
  splitVerificationIssues,
} from "./verificationViewModel";

const baseIssue: VerificationIssueResult = {
  issueRef: "issue-1",
  issueTitle: "金额不一致",
  severity: "high",
  status: "resolved",
};

function issue(status: VerificationIssueResult["status"], issueRef: string): VerificationIssueResult {
  return { ...baseIssue, issueRef, status };
}

describe("verificationViewModel", () => {
  it("formats local datetime for verification headers", () => {
    expect(fmtFull("2026-05-30T10:20:00")).toBe("2026-05-30 10:20");
  });

  it("calculates adoption percentage from explicit rate or counts", () => {
    expect(calculateAdoptionPct(0.756, 1, 3)).toBe(76);
    expect(calculateAdoptionPct(null, 2, 4)).toBe(50);
    expect(calculateAdoptionPct(undefined, 0, 0)).toBe(0);
  });

  it("splits verification issues by status", () => {
    const result = splitVerificationIssues([
      issue("resolved", "a"),
      issue("persists", "b"),
      issue("cant_tell", "c"),
    ]);

    expect(result.resolvedItems.map((item) => item.issueRef)).toEqual(["a"]);
    expect(result.persistsItems.map((item) => item.issueRef)).toEqual(["b"]);
    expect(result.cantTellItems.map((item) => item.issueRef)).toEqual(["c"]);
  });

  it("suggests full review when cant-tell ratio reaches 40 percent", () => {
    expect(getReviewSuggestionStats([
      issue("cant_tell", "a"),
      issue("cant_tell", "b"),
      issue("resolved", "c"),
      issue("resolved", "d"),
      issue("resolved", "e"),
    ])).toMatchObject({
      cantTellCount: 2,
      cantTellRatio: 0.4,
      shouldSuggestReview: true,
    });

    expect(getReviewSuggestionStats([issue("cant_tell", "a"), issue("resolved", "b"), issue("resolved", "c")]).shouldSuggestReview).toBe(false);
  });

  it("keeps severity and grade display labels stable", () => {
    expect(sevLabel("high")).toBe("HIGH");
    expect(sevLabel("mid")).toBe("MID");
    expect(sevLabel("low")).toBe("LOW");
    expect(gradeColor("A")).toContain("175");
    expect(gradeColor("C")).toBe("var(--terra)");
  });
});
