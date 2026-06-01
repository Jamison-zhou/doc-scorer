import { describe, expect, it } from "vitest";
import type { CsvLineError, CsvUserRow } from "@/lib/platform/csvParser";
import {
  CSV_IMPORT_MAX_ROWS,
  IMPORT_TEMP_PASSWORD_CHARS,
  applyImportRowFailure,
  applyImportRowSuccess,
  buildCsvImportError,
  buildCsvUserCreateData,
  buildCsvUserUpdateData,
  createImportResult,
  formatImportTempPassword,
  getCsvFileBlocker,
  getCsvRowLimitBlocker,
} from "./importCsvRouteModel";

describe("admin users import-csv route model", () => {
  const row: CsvUserRow = {
    email: "user@example.com",
    name: "User",
    role: "presales",
  };

  it("builds validation error bodies and file blockers", () => {
    expect(buildCsvImportError("INVALID_INPUT", "missing")).toEqual({
      error: "INVALID_INPUT",
      message: "missing",
    });
    expect(getCsvFileBlocker(null)).toEqual({
      status: 400,
      body: buildCsvImportError("INVALID_INPUT", "缺少 file 字段"),
    });
    expect(getCsvFileBlocker("not-file")).toEqual({
      status: 400,
      body: buildCsvImportError("INVALID_INPUT", "缺少 file 字段"),
    });
    expect(getCsvFileBlocker(new File(["email,name,role"], "users.csv"))).toBeNull();
  });

  it("builds row-limit blockers", () => {
    expect(getCsvRowLimitBlocker(Array.from({ length: CSV_IMPORT_MAX_ROWS }))).toBeNull();
    expect(getCsvRowLimitBlocker(Array.from({ length: CSV_IMPORT_MAX_ROWS + 1 }))).toEqual({
      status: 400,
      body: buildCsvImportError("TOO_MANY_ROWS", `CSV 最多支持 ${CSV_IMPORT_MAX_ROWS} 行`),
    });
  });

  it("tracks import counters and row failures", () => {
    const parseErrors: CsvLineError[] = [{ line: 2, message: "invalid email" }];
    const result = createImportResult(parseErrors);

    expect(result).toEqual({ created: 0, updated: 0, skipped: 0, errors: parseErrors });

    applyImportRowSuccess(result, true);
    applyImportRowSuccess(result, false);
    applyImportRowFailure(result, row);

    expect(result.created).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.errors.at(-1)).toEqual({
      line: -1,
      message: "导入失败 (user@example.com)，请检查数据或联系管理员",
    });
  });

  it("formats import temporary passwords from bytes", () => {
    const password = formatImportTempPassword(Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]));

    expect(password).toBe("abcdefgh");
    expect(password).toHaveLength(8);
    expect([...password].every((char) => IMPORT_TEMP_PASSWORD_CHARS.includes(char))).toBe(true);
  });

  it("builds update and create payloads", () => {
    expect(buildCsvUserUpdateData({ ...row, daily_quota: 20 })).toEqual({
      name: "User",
      role: "presales",
      daily_quota: 20,
    });
    expect(buildCsvUserUpdateData(row)).toEqual({
      name: "User",
      role: "presales",
    });
    expect(buildCsvUserCreateData(row, "hash")).toEqual({
      email: "user@example.com",
      name: "User",
      role: "presales",
      daily_quota: 100,
      password_hash: "hash",
      password_must_change: true,
      is_active: true,
    });
    expect(buildCsvUserCreateData({ ...row, daily_quota: 30 }, "hash")).toMatchObject({
      daily_quota: 30,
    });
  });
});
