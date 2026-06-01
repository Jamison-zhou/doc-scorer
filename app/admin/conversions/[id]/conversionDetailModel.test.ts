import { describe, expect, it } from "vitest";
import {
  buildConversionGenerateRequest,
  getConversionCreatedLabel,
  getConversionElapsedLabel,
  getConversionErrorMessage,
  getConversionFileName,
  getConversionGeneratedAt,
  getConversionProjectTitle,
  getConversionRunHref,
  getConversionShortId,
} from "./conversionDetailModel";
import type { ConversionDetailRecord } from "./conversionDetailTypes";

function detailRecord(overrides: Partial<ConversionDetailRecord> = {}): ConversionDetailRecord {
  return {
    id: "abcdef1234567890",
    run_id: "run-1",
    status: "completed",
    output: null,
    error_message: null,
    created_at: new Date("2026-05-31T01:02:00"),
    completed_at: null,
    user: { name: "Alice", email: "alice@example.com" },
    run: {
      id: "run-1",
      project_name: "项目 A",
      total_issues: 0,
      file: { filename: "需求.docx" },
    },
    ...overrides,
  };
}

describe("conversionDetailModel", () => {
  it("derives stable display fields with fallbacks", () => {
    const conversion = detailRecord();

    expect(getConversionShortId(conversion.id)).toBe("abcdef123456");
    expect(getConversionProjectTitle(conversion)).toBe("项目 A");
    expect(getConversionFileName(conversion)).toBe("需求.docx");
    expect(getConversionProjectTitle(detailRecord({ run: null }))).toBe("(未识别项目)");
    expect(getConversionFileName(detailRecord({ run: null }))).toBe("(文件已删除)");
  });

  it("builds navigation and timing labels", () => {
    const conversion = detailRecord({
      created_at: new Date("2026-05-31T00:00:00Z"),
      completed_at: new Date("2026-05-31T00:01:30Z"),
    });

    expect(getConversionRunHref(conversion)).toBe("/admin/runlogs/run-1");
    expect(getConversionRunHref(detailRecord({ run: null }))).toBeNull();
    expect(getConversionElapsedLabel(conversion)).toBe("耗时 90s");
    expect(getConversionElapsedLabel(detailRecord({ completed_at: null }))).toBeNull();
    expect(getConversionCreatedLabel(detailRecord())).toBe("创建 2026-05-31 01:02");
  });

  it("formats error and generated metadata", () => {
    expect(getConversionErrorMessage(detailRecord({ error_message: null }))).toBe("未知错误");
    expect(getConversionErrorMessage(detailRecord({ error_message: "llm down" }))).toBe("llm down");
    expect(getConversionGeneratedAt(detailRecord({ completed_at: new Date("2026-05-31T00:00:00Z") }))).toBe(
      "2026-05-31T00:00:00.000Z",
    );
    expect(getConversionGeneratedAt(detailRecord({ completed_at: null }))).toBeNull();
  });

  it("builds the BreakdownView generation request", () => {
    expect(buildConversionGenerateRequest("run-1")).toEqual({
      url: "/api/admin/conversions",
      method: "POST",
      body: { runId: "run-1" },
    });
  });
});
