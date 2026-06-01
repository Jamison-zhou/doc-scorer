import { describe, expect, it } from "vitest";
import {
  CASE_EXPORT_MAX,
  buildCaseExportHeaders,
  buildCaseExportQueryInput,
  buildCaseExportWhere,
  buildCasesCsv,
  csvEscapeCaseExportValue,
  formatCaseExportReviewer,
} from "./caseExportRouteModel";

describe("admin cases export route model", () => {
  it("maps URL search params into export query input", () => {
    const url = new URL(
      "http://localhost/api/admin/cases/export?outcome=draft&outcome=standard&industry=学校&hasSolution=true&search=食堂",
    );

    expect(buildCaseExportQueryInput(url)).toEqual({
      outcomes: ["draft", "standard"],
      industry: "学校",
      hasSolution: "true",
      search: "食堂",
    });
  });

  it("builds Prisma where filters from export query input", () => {
    expect(
      buildCaseExportWhere({
        outcomes: ["draft"],
        industry: "学校",
        hasSolution: "false",
        search: "餐补",
      }),
    ).toEqual({
      outcome: { in: ["draft"] },
      industry_tag: { contains: "学校", mode: "insensitive" },
      solution_id: null,
      OR: [
        { title: { contains: "餐补", mode: "insensitive" } },
        { client_name: { contains: "餐补", mode: "insensitive" } },
        { industry_tag: { contains: "餐补", mode: "insensitive" } },
      ],
    });
  });

  it("escapes CSV values and formats reviewers", () => {
    expect(csvEscapeCaseExportValue(null)).toBe("");
    expect(csvEscapeCaseExportValue("plain")).toBe("plain");
    expect(csvEscapeCaseExportValue('a,"b"')).toBe('"a,""b"""');
    expect(formatCaseExportReviewer(null)).toBe("");
    expect(formatCaseExportReviewer({ name: "Alice", email: null })).toBe("Alice");
    expect(formatCaseExportReviewer({ name: "Alice", email: "a@example.com" })).toBe("Alice<a@example.com>");
  });

  it("builds cases CSV body with BOM, headers, flags, and reviewer labels", () => {
    const csv = buildCasesCsv([
      {
        id: "case-1",
        title: "餐补",
        client_name: "客户",
        industry_tag: "学校",
        outcome: "draft",
        outcome_note: null,
        source: "manual",
        created_at: new Date("2026-05-01T00:00:00.000Z"),
        updated_at: new Date("2026-05-02T00:00:00.000Z"),
        solution_id: "solution-1",
        requirement_run_id: null,
        reviewer: { name: "Alice", email: "a@example.com" },
      },
    ]);

    expect(csv.startsWith("\uFEFFid,title,client_name")).toBe(true);
    expect(csv).toContain("case-1,餐补,客户,学校,draft");
    expect(csv).toContain("yes,no,Alice<a@example.com>");
  });

  it("builds export headers and keeps the export limit explicit", () => {
    expect(CASE_EXPORT_MAX).toBe(5000);
    expect(buildCaseExportHeaders(new Date("2026-05-31T12:00:00.000Z"))).toEqual({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="cases-2026-05-31.csv"',
    });
  });
});
