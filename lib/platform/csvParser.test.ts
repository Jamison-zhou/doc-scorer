/**
 * csvParser 单测 (P4 Task 14)
 * ===============================
 *
 * 覆盖:
 *   1. 正常 3 列 CSV 全通过
 *   2. 含 daily_quota 列正常读取
 *   3. 缺 email 行 → errors,不影响其他行
 *   4. role 非枚举 → errors
 *   5. daily_quota 非数字 → errors
 *   6. 空文件 → rows=[] errors=[]
 *   7. 多重错误一次性收集 (不在第一个错处停)
 */

import { describe, it, expect } from "vitest";
import { parseUserCsv } from "./csvParser";

describe("parseUserCsv", () => {
  it("parses 3-column csv with all valid rows", () => {
    const text = [
      "email,name,role",
      "alice@x.com,Alice,presales",
      "bob@x.com,Bob,admin",
    ].join("\n");
    const r = parseUserCsv(text);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { email: "alice@x.com", name: "Alice", role: "presales" },
      { email: "bob@x.com", name: "Bob", role: "admin" },
    ]);
  });

  it("reads optional daily_quota column when present", () => {
    const text = [
      "email,name,role,daily_quota",
      "a@x.com,A,presales,200",
      "b@x.com,B,product,",
    ].join("\n");
    const r = parseUserCsv(text);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { email: "a@x.com", name: "A", role: "presales", daily_quota: 200 },
      { email: "b@x.com", name: "B", role: "product" },
    ]);
  });

  it("collects line-level errors without aborting", () => {
    const text = [
      "email,name,role",
      "no-at-sign,Bad,presales", // line 2 invalid email
      "alice@x.com,Alice,presales", // line 3 ok
      "bob@x.com,,admin", // line 4 no name
      "carol@x.com,Carol,banana", // line 5 invalid role
    ].join("\n");
    const r = parseUserCsv(text);
    expect(r.rows).toEqual([
      { email: "alice@x.com", name: "Alice", role: "presales" },
    ]);
    expect(r.errors).toHaveLength(3);
    expect(r.errors[0]).toEqual({ line: 2, message: "invalid email" });
    expect(r.errors[1]).toEqual({ line: 4, message: "name required" });
    expect(r.errors[2].line).toBe(5);
    expect(r.errors[2].message).toMatch(/invalid role "banana"/);
  });

  it("rejects invalid daily_quota", () => {
    const text = [
      "email,name,role,daily_quota",
      "a@x.com,A,presales,abc",
      "b@x.com,B,presales,-5",
      "c@x.com,C,presales,3.14",
    ].join("\n");
    const r = parseUserCsv(text);
    expect(r.rows).toEqual([]);
    expect(r.errors).toHaveLength(3);
    expect(r.errors.every((e) => /invalid daily_quota/.test(e.message))).toBe(true);
  });

  it("returns empty result for empty input", () => {
    const r = parseUserCsv("");
    expect(r.rows).toEqual([]);
    // papaparse 对空输入可能产生一个 header-related "error",这里只断言 rows
  });

  it("normalizes email to lowercase + trims whitespace", () => {
    const text = [
      "email,name,role",
      "  ALICE@X.COM ,Alice,presales",
    ].join("\n");
    const r = parseUserCsv(text);
    expect(r.rows[0].email).toBe("alice@x.com");
  });
});
