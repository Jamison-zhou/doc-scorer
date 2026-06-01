import { describe, expect, it } from "vitest";
import type { ImportResult } from "./userTableTypes";
import {
  buildAddUserPayload,
  formatCsvFileSize,
  getDefaultQuotaForRole,
  getVisibleImportErrors,
} from "./userTableModalModel";

describe("userTableModalModel", () => {
  it("defaults quota by selected role", () => {
    expect(getDefaultQuotaForRole("presales")).toBe(20);
    expect(getDefaultQuotaForRole("admin")).toBeNull();
    expect(getDefaultQuotaForRole("director")).toBeNull();
    expect(getDefaultQuotaForRole("pm")).toBeNull();
  });

  it("validates and trims the add-user payload", () => {
    expect(
      buildAddUserPayload({
        name: "  王栎安  ",
        email: "  wang@example.com  ",
        role: "presales",
        quota: 20,
      }),
    ).toEqual({
      ok: true,
      payload: {
        name: "王栎安",
        email: "wang@example.com",
        role: "presales",
        daily_quota: 20,
      },
    });

    expect(
      buildAddUserPayload({
        name: " ",
        email: "not-an-email",
        role: "pm",
        quota: null,
      }),
    ).toEqual({ ok: false, error: "请填写有效的姓名和邮箱" });
  });

  it("formats the selected csv file size", () => {
    expect(formatCsvFileSize(1024)).toBe("1.0 KB");
    expect(formatCsvFileSize(1536)).toBe("1.5 KB");
  });

  it("limits visible csv import errors and reports the remaining count", () => {
    const result: ImportResult = {
      created: 1,
      updated: 2,
      skipped: 3,
      errors: Array.from({ length: 23 }, (_, index) => ({
        line: index === 0 ? 0 : index + 1,
        message: `row ${index + 1}`,
      })),
    };

    expect(getVisibleImportErrors(result)).toEqual({
      visibleErrors: result.errors.slice(0, 20),
      remainingCount: 3,
    });
  });
});
