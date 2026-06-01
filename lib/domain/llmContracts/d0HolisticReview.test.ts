import { describe, it, expect, vi } from "vitest";
import {
  D0_HOLISTIC_CONTRACT_VERSION,
  D0_HOLISTIC_JSON_SCHEMA,
  parseD0HolisticReviewResult,
} from "./d0HolisticReview";

describe("D0 holistic-review LLM contract", () => {
  it("exports a stable version and JSON schema", () => {
    expect(D0_HOLISTIC_CONTRACT_VERSION).toBe("d0_holistic.v1");
    expect(D0_HOLISTIC_JSON_SCHEMA.type).toBe("object");
    expect(D0_HOLISTIC_JSON_SCHEMA.required).toContain("themes");
  });

  it("normalizes valid output and preserves existing sanitization behavior", () => {
    const result = parseD0HolisticReviewResult({
      themes: [
        { title: "一、合法主题", items: [{ title: "ok", severity: "high" }] },
        { title: 123, items: [{ title: "drop" }] },
        { title: "二、空 items", items: [] },
        { title: "三、items 全无 title", items: [{ title: undefined }] },
        null,
        { title: "四、部分合法", items: [{ title: "ok2" }, null, { title: undefined }] },
      ],
      closing: "summary",
      completeness_gaps: ["项目背景", "报价"],
      adjustment: -2,
      adjustment_reason: "内容质量差",
      score: 92,
    });

    expect(result.themes).toHaveLength(2);
    expect(result.themes[0]!.title).toBe("一、合法主题");
    expect(result.themes[1]!.title).toBe("四、部分合法");
    expect(result.themes[1]!.items).toEqual([{ title: "ok2" }]);
    expect(result.completeness_gaps).toEqual(["项目背景"]);
    expect(result.adjustment).toBe(-2);
    expect(result.adjustment_reason).toBe("内容质量差");
    expect(result.grade).toBe("A");
  });

  it("keeps legacy optional fields undefined when the LLM omits them", () => {
    const result = parseD0HolisticReviewResult({
      themes: [{ title: "x", items: [{ title: "y" }] }],
    });

    expect(result.completeness_gaps).toBeUndefined();
    expect(result.adjustment).toBeUndefined();
    expect(result.adjustment_reason).toBeUndefined();
  });

  it("clamps adjustment to the existing plus/minus 5 range", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const high = parseD0HolisticReviewResult({
        themes: [{ title: "x", items: [{ title: "y" }] }],
        adjustment: 99,
      });
      const low = parseD0HolisticReviewResult({
        themes: [{ title: "x", items: [{ title: "y" }] }],
        adjustment: -100,
      });

      expect(high.adjustment).toBe(5);
      expect(low.adjustment).toBe(-5);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("rejects missing or malformed themes with the existing D0 error code", () => {
    expect(() => parseD0HolisticReviewResult(null)).toThrow("D0_HOLISTIC_INVALID_JSON");
    expect(() => parseD0HolisticReviewResult({ closing: "x" })).toThrow("D0_HOLISTIC_INVALID_JSON");
    expect(() => parseD0HolisticReviewResult({ themes: "not-array" })).toThrow("D0_HOLISTIC_INVALID_JSON");
  });
});
