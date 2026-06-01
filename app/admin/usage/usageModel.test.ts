import { describe, expect, it } from "vitest";
import {
  buildUsageBuckets,
  calculateAverageRuns,
  calculateAverageTokens,
  calculateDailyOutputShare,
  formatUsageNumber,
  getStageMeta,
  getUsageBucketMax,
  mapDailyTokenRows,
} from "./usageModel";

describe("usageModel", () => {
  it("formats nullable and bigint usage numbers", () => {
    expect(formatUsageNumber(null)).toBe("0");
    expect(formatUsageNumber(undefined)).toBe("0");
    expect(formatUsageNumber(12345n)).toBe("12,345");
  });

  it("calculates chart and bucket presentation values", () => {
    expect(getUsageBucketMax({ bucket0: 0, bucket1to5: 0, bucket5plus: 0 })).toBe(1);
    expect(getUsageBucketMax({ bucket0: 3, bucket1to5: 9, bucket5plus: 5 })).toBe(9);
    expect(calculateDailyOutputShare([])).toBe(30);
    expect(calculateDailyOutputShare([{ day: "05-01", tIn: 20, tOut: 10 }])).toBe(33);
  });

  it("builds anonymous monthly team usage buckets", () => {
    expect(buildUsageBuckets(10, [
      { user_id: "a", cnt: 1n },
      { user_id: "b", cnt: 5n },
      { user_id: "c", cnt: 6n },
    ])).toEqual({ bucket0: 7, bucket1to5: 2, bucket5plus: 1 });
  });

  it("calculates anonymous team averages", () => {
    expect(calculateAverageRuns(2, 5)).toBe(3);
    expect(calculateAverageRuns(0, 5)).toBe(0);
    expect(calculateAverageTokens(2, 100n, 50n)).toBe(75);
    expect(calculateAverageTokens(0, 100n, 50n)).toBe(0);
  });

  it("maps raw daily token rows to chart points", () => {
    expect(mapDailyTokenRows([{ day: "05-01", t_in: 10n, t_out: 3n }])).toEqual([
      { day: "05-01", tIn: 10, tOut: 3 },
    ]);
  });

  it("returns known stage metadata and safe unknown fallbacks", () => {
    expect(getStageMeta("extract")).toEqual({
      name: "提取需求点",
      hint: "把文档里的需求条目一条条抠出来",
    });
    expect(getStageMeta("unknown")).toEqual({ name: "unknown", hint: "" });
  });
});
