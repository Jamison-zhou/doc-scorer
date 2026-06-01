import { describe, expect, it } from "vitest";
import {
  buildCaseBreakdownLlmFailedBody,
  buildCaseBreakdownLlmNotConfiguredBody,
  buildCaseBreakdownNoSourceTextBody,
  buildCaseBreakdownNotFoundBody,
  buildCaseBreakdownSuccessBody,
  buildCaseBreakdownUpdateData,
  getCaseBreakdownGeneratedBy,
  getCaseBreakdownProjectName,
  getCaseBreakdownSourceText,
  hasUsableCaseBreakdownSourceText,
} from "./caseGenerateBreakdownRouteModel";

describe("admin case generate-breakdown route model", () => {
  const longRunText = "run extracted ".repeat(6);
  const longManualText = "manual requirement ".repeat(5);

  it("selects run extracted text before manual requirement", () => {
    expect(
      getCaseBreakdownSourceText({
        manual_requirement: longManualText,
        requirement_run: { extracted_text: longRunText, detection_report: null },
      }),
    ).toBe(longRunText);
    expect(
      getCaseBreakdownSourceText({
        manual_requirement: longManualText,
        requirement_run: null,
      }),
    ).toBe(longManualText);
    expect(getCaseBreakdownSourceText({ manual_requirement: null, requirement_run: null })).toBe("");
  });

  it("validates source text length after trimming", () => {
    expect(hasUsableCaseBreakdownSourceText("a".repeat(50))).toBe(true);
    expect(hasUsableCaseBreakdownSourceText(`  ${"a".repeat(49)}  `)).toBe(false);
  });

  it("derives project name from detection report when available", () => {
    expect(
      getCaseBreakdownProjectName({
        title: "Case Title",
        requirement_run: {
          detection_report: { project_name: "Report Project" },
        },
      }),
    ).toBe("Report Project");
    expect(
      getCaseBreakdownProjectName({
        title: "Case Title",
        requirement_run: {
          detection_report: { project_name: 123 },
        },
      }),
    ).toBe("Case Title");
    expect(
      getCaseBreakdownProjectName({
        title: "Case Title",
        requirement_run: {
          detection_report: ["bad"],
        },
      }),
    ).toBe("Case Title");
  });

  it("builds stable error and success bodies", () => {
    expect(buildCaseBreakdownNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildCaseBreakdownNoSourceTextBody()).toEqual({
      error: "NO_SOURCE_TEXT",
      message: "无可用需求文本(run 没存全文 / manual 文本太短)",
    });
    expect(buildCaseBreakdownLlmNotConfiguredBody(new Error("missing key"))).toEqual({
      error: "LLM_NOT_CONFIGURED",
      message: "missing key",
    });
    expect(buildCaseBreakdownLlmFailedBody()).toEqual({
      error: "LLM_FAILED",
      message: "LLM 综述生成失败,请重试或检查 LLM 配置",
    });
    expect(buildCaseBreakdownSuccessBody({ items: [] })).toEqual({
      ok: true,
      breakdown: { items: [] },
    });
  });

  it("builds generated-by fallback and update payloads", () => {
    const generatedAt = new Date("2026-05-31T00:00:00.000Z");
    const breakdown = { modules: [{ title: "A" }] };

    expect(getCaseBreakdownGeneratedBy({ email: "admin@example.com", name: "Admin" })).toBe("admin@example.com");
    expect(getCaseBreakdownGeneratedBy({ email: null, name: "Admin" })).toBe("Admin");
    expect(getCaseBreakdownGeneratedBy({ email: null, name: null })).toBe("admin");
    expect(buildCaseBreakdownUpdateData(breakdown, "admin@example.com", generatedAt)).toEqual({
      requirements_breakdown: breakdown,
      breakdown_generated_at: generatedAt,
      breakdown_generated_by: "admin@example.com",
    });
  });
});
