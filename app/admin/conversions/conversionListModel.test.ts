import { describe, expect, it } from "vitest";
import {
  formatConversionDate,
  getConversionElapsedSeconds,
  getConversionPageHref,
  getConversionSkip,
  getConversionStatusMeta,
  getTotalConversionPages,
  parseConversionPage,
} from "./conversionListModel";

describe("conversionListModel", () => {
  it("parses page search params safely", () => {
    expect(parseConversionPage(undefined)).toBe(1);
    expect(parseConversionPage("0")).toBe(1);
    expect(parseConversionPage("bad")).toBe(1);
    expect(parseConversionPage("3")).toBe(3);
  });

  it("calculates pagination values", () => {
    expect(getConversionSkip(3, 20)).toBe(40);
    expect(getTotalConversionPages(0, 20)).toBe(1);
    expect(getTotalConversionPages(41, 20)).toBe(3);
    expect(getConversionPageHref(1)).toBe("/admin/conversions");
    expect(getConversionPageHref(2)).toBe("/admin/conversions?page=2");
  });

  it("formats timestamps and elapsed seconds", () => {
    expect(getConversionElapsedSeconds(
      new Date("2026-05-31T00:00:00Z"),
      new Date("2026-05-31T00:01:30Z"),
    )).toBe(90);
    expect(getConversionElapsedSeconds(new Date("2026-05-31T00:00:00Z"), null)).toBeNull();
    expect(formatConversionDate(new Date("2026-05-31T01:02:00"))).toBe("2026-05-31 01:02");
  });

  it("maps known and unknown conversion statuses", () => {
    expect(getConversionStatusMeta("completed").label).toBe("✓ 已完成");
    expect(getConversionStatusMeta("unknown").label).toBe("⏳ 进行中");
  });
});
