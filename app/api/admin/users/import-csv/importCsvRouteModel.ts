import type { CsvLineError, CsvUserRow } from "@/lib/platform/csvParser";

export const CSV_IMPORT_MAX_ROWS = 500;
export const IMPORT_TEMP_PASSWORD_CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*";

export interface CsvImportErrorBody {
  error: "INVALID_INPUT" | "TOO_MANY_ROWS";
  message: string;
}

export interface CsvImportBlocker {
  status: 400;
  body: CsvImportErrorBody;
}

export interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: CsvLineError[];
}

export function buildCsvImportError(error: CsvImportErrorBody["error"], message: string): CsvImportErrorBody {
  return { error, message };
}

export function getCsvFileBlocker(file: FormDataEntryValue | null): CsvImportBlocker | null {
  if (!(file instanceof File)) {
    return { status: 400, body: buildCsvImportError("INVALID_INPUT", "缺少 file 字段") };
  }

  return null;
}

export function getCsvRowLimitBlocker(rows: unknown[]): CsvImportBlocker | null {
  if (rows.length <= CSV_IMPORT_MAX_ROWS) return null;

  return {
    status: 400,
    body: buildCsvImportError("TOO_MANY_ROWS", `CSV 最多支持 ${CSV_IMPORT_MAX_ROWS} 行`),
  };
}

export function createImportResult(parseErrors: CsvLineError[]): ImportResult {
  return {
    created: 0,
    updated: 0,
    skipped: 0,
    errors: [...parseErrors],
  };
}

export function applyImportRowSuccess(result: ImportResult, wasNew: boolean): void {
  if (wasNew) result.created++;
  else result.updated++;
}

export function applyImportRowFailure(result: ImportResult, row: Pick<CsvUserRow, "email">): void {
  result.skipped++;
  result.errors.push({
    line: -1,
    message: `导入失败 (${row.email})，请检查数据或联系管理员`,
  });
}

export function formatImportTempPassword(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => IMPORT_TEMP_PASSWORD_CHARS[byte % IMPORT_TEMP_PASSWORD_CHARS.length])
    .join("");
}

export function buildCsvUserUpdateData(row: CsvUserRow) {
  return {
    name: row.name,
    role: row.role,
    ...(row.daily_quota !== undefined && { daily_quota: row.daily_quota }),
  };
}

export function buildCsvUserCreateData(row: CsvUserRow, passwordHash: string) {
  return {
    email: row.email,
    name: row.name,
    role: row.role,
    daily_quota: row.daily_quota ?? 100,
    password_hash: passwordHash,
    password_must_change: true,
    is_active: true,
  };
}
