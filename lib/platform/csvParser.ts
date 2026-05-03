/**
 * CSV 用户导入解析 (P4 Task 14)
 * ==================================
 *
 * 输入:CSV 文本 (header: email, name, role[, daily_quota])
 * 输出:{ rows: 校验通过的行, errors: 行级错误数组 }
 *
 * 校验规则
 * --------
 * - email 必填且含 "@"
 * - name 必填
 * - role 必须是 presales | product | admin (枚举)
 * - daily_quota 可选,缺省 100;数字外的字符 → 错误
 *
 * 错误不中断:某行错只记 errors,不影响其他行解析。
 * (上层路由根据 errors 决定要不要 200/207 返回)
 */

import Papa from "papaparse";

export type CsvRole = "presales" | "product" | "admin";
const ROLE_VALUES: readonly CsvRole[] = ["presales", "product", "admin"] as const;

export interface CsvUserRow {
  email: string;
  name: string;
  role: CsvRole;
  daily_quota?: number;
}

export interface CsvLineError {
  line: number; // 1-based;1 是 header,数据从第 2 行起
  message: string;
}

export interface CsvParseResult {
  rows: CsvUserRow[];
  errors: CsvLineError[];
}

/** 逐行宽容解析:某行错只入 errors,不抛。 */
export function parseUserCsv(text: string): CsvParseResult {
  const out = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const errors: CsvLineError[] = out.errors.map((e) => ({
    line: (e.row ?? -1) + 2, // papaparse row 是 0-based 数据行
    message: e.message,
  }));
  const rows: CsvUserRow[] = [];

  out.data.forEach((r, i) => {
    const lineNo = i + 2; // 数据从第 2 行起 (header=1)
    const email = (r.email ?? "").trim().toLowerCase();
    const name = (r.name ?? "").trim();
    const role = (r.role ?? "").trim() as CsvRole;
    const dqRaw = (r.daily_quota ?? "").trim();

    if (!email || !email.includes("@")) {
      errors.push({ line: lineNo, message: "invalid email" });
      return;
    }
    if (!name) {
      errors.push({ line: lineNo, message: "name required" });
      return;
    }
    if (!ROLE_VALUES.includes(role)) {
      errors.push({
        line: lineNo,
        message: `invalid role "${r.role}" (must be presales|product|admin)`,
      });
      return;
    }

    let daily_quota: number | undefined;
    if (dqRaw) {
      const n = Number(dqRaw);
      if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
        errors.push({ line: lineNo, message: `invalid daily_quota "${dqRaw}"` });
        return;
      }
      daily_quota = n;
    }

    rows.push({ email, name, role, ...(daily_quota !== undefined && { daily_quota }) });
  });

  return { rows, errors };
}
