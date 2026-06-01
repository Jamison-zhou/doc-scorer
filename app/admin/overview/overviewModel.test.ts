import { describe, expect, it } from "vitest";
import {
  calculateOverviewAverageSubmissionsPerUser,
  calculateOverviewPeriodDelta,
  calculateOverviewRecheckRate,
  extractOverviewTopThemes,
  formatOverviewNumber,
  formatOverviewPercent,
  getOverviewAdoptionColor,
  getOverviewDateRange,
  getOverviewMaxCount,
  getOverviewSeverityTotal,
  mapOverviewDailyTrend,
  mapOverviewSeverityStats,
  mapOverviewTopUsers,
  parseOverviewTimeRange,
} from "./overviewModel";

describe("overview model", () => {
  it("parses supported ranges and falls back to month", () => {
    expect(parseOverviewTimeRange("week")).toBe("week");
    expect(parseOverviewTimeRange("quarter")).toBe("quarter");
    expect(parseOverviewTimeRange("month")).toBe("month");
    expect(parseOverviewTimeRange("bad")).toBe("month");
    expect(parseOverviewTimeRange(undefined)).toBe("month");
  });

  it("builds local date windows for week, month, and quarter", () => {
    const now = new Date(2026, 4, 31, 15, 30, 0);

    const week = getOverviewDateRange("week", now);
    expect(week.from).toEqual(new Date(2026, 4, 25));
    expect(week.prevFrom).toEqual(new Date(2026, 4, 18));
    expect(week.now).toBe(now);

    const month = getOverviewDateRange("month", now);
    expect(month.from).toEqual(new Date(2026, 4, 1));
    expect(month.prevFrom).toEqual(new Date(2026, 3, 1));

    const quarter = getOverviewDateRange("quarter", now);
    expect(quarter.from).toEqual(new Date(2026, 3, 1));
    expect(quarter.prevFrom).toEqual(new Date(2026, 0, 1));
  });

  it("maps aggregate rows into rates and totals", () => {
    expect(mapOverviewSeverityStats({
      total_runs: 4n,
      passed_runs: 3n,
      sum_high: 2n,
      sum_mid: 5n,
      sum_low: 7n,
    })).toEqual({
      passRate: 0.75,
      totalHigh: 2,
      totalMid: 5,
      totalLow: 7,
    });

    expect(mapOverviewSeverityStats(undefined)).toEqual({
      passRate: null,
      totalHigh: 0,
      totalMid: 0,
      totalLow: 0,
    });
  });

  it("maps daily trend and top user rows", () => {
    expect(mapOverviewDailyTrend([{
      day: new Date(2026, 4, 3),
      total_runs: 4n,
      passed_runs: 3n,
      sum_issues: 10n,
    }])).toEqual([{
      date: "05-03",
      passRate: 0.75,
      avgIssues: 2.5,
      total: 3,
    }]);

    expect(mapOverviewTopUsers([{
      name: null,
      email: "fallback@example.com",
      cnt: 5n,
      avg_adoption: "0.8",
    }])).toEqual([{
      name: "fallback@example.com",
      email: "fallback@example.com",
      count: 5,
      avgAdoptionRate: 0.8,
    }]);
  });

  it("extracts sorted top themes and ignores empty themes", () => {
    expect(extractOverviewTopThemes([
      { holistic_report: { themes: [
        { title: "边界条件", items: [1] },
        { title: " 角色权限 ", items: [1, 2] },
        { title: "空项", items: [] },
      ] } },
      { holistic_report: { themes: [{ title: "边界条件", items: [1] }] } },
      { holistic_report: null },
    ])).toEqual([
      { title: "边界条件", count: 2 },
      { title: "角色权限", count: 1 },
    ]);
  });

  it("formats dashboard display values and simple derived numbers", () => {
    expect(formatOverviewPercent(0.756)).toBe("75.6%");
    expect(formatOverviewPercent(null)).toBe("—");
    expect(formatOverviewNumber(123456)).toBe("123,456");
    expect(getOverviewAdoptionColor(null)).toBe("var(--ink-4)");
    expect(getOverviewAdoptionColor(0.8)).toBe("var(--ok)");
    expect(getOverviewAdoptionColor(0.6)).toBe("var(--ink-2)");
    expect(getOverviewAdoptionColor(0.5)).toBe("var(--high)");
    expect(calculateOverviewPeriodDelta(120, 100)).toBe(20);
    expect(calculateOverviewPeriodDelta(120, 0)).toBeNull();
    expect(calculateOverviewAverageSubmissionsPerUser(9, 3)).toBe(3);
    expect(calculateOverviewAverageSubmissionsPerUser(9, 0)).toBeNull();
    expect(calculateOverviewRecheckRate(2, 5)).toBe(0.4);
    expect(calculateOverviewRecheckRate(2, 0)).toBeNull();
    expect(getOverviewSeverityTotal({ totalHigh: 1, totalMid: 2, totalLow: 3 })).toBe(6);
    expect(getOverviewMaxCount([{ count: 4 }, { count: 2 }])).toBe(4);
    expect(getOverviewMaxCount([])).toBe(1);
  });
});
