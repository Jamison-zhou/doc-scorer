import { describe, expect, it } from "vitest";
import {
  calculateStandardsCoverageRate,
  getStandardsCandidateReviewerLabel,
  getStandardsReuseCountLabel,
  shouldShowStandardsPendingOverflow,
  sortStandardsTopModules,
} from "./standardsPageModel";

describe("standardsPageModel", () => {
  it("calculates rounded standards coverage with a zero-case fallback", () => {
    expect(calculateStandardsCoverageRate(0, 10)).toBe(0);
    expect(calculateStandardsCoverageRate(3, 1)).toBe(33);
    expect(calculateStandardsCoverageRate(6, 5)).toBe(83);
  });

  it("sorts top modules by reuse count descending without mutating input order", () => {
    const modules = [
      { id: "m1", name: "A", candidate: { reuse_count: 2 } },
      { id: "m2", name: "B", candidate: { reuse_count: null } },
      { id: "m3", name: "C", candidate: { reuse_count: 9 } },
    ];

    expect(sortStandardsTopModules(modules).map((module) => module.id)).toEqual(["m3", "m1", "m2"]);
    expect(modules.map((module) => module.id)).toEqual(["m1", "m2", "m3"]);
  });

  it("formats reuse count and reviewer fallbacks exactly as the table displays them", () => {
    expect(getStandardsReuseCountLabel({ candidate: { reuse_count: 7 } })).toBe(7);
    expect(getStandardsReuseCountLabel({ candidate: { reuse_count: null } })).toBe("—");
    expect(getStandardsReuseCountLabel({ candidate: null })).toBe("—");

    expect(getStandardsCandidateReviewerLabel({ reviewer: { name: "张三", email: "a@example.com" } })).toBe("张三");
    expect(getStandardsCandidateReviewerLabel({ reviewer: { name: null, email: "a@example.com" } })).toBe("a@example.com");
    expect(getStandardsCandidateReviewerLabel({ reviewer: null })).toBe("系统导入");
  });

  it("shows overflow copy only when pending candidates exceed the visible list size", () => {
    expect(shouldShowStandardsPendingOverflow(10)).toBe(false);
    expect(shouldShowStandardsPendingOverflow(11)).toBe(true);
    expect(shouldShowStandardsPendingOverflow(3, 2)).toBe(true);
  });
});
