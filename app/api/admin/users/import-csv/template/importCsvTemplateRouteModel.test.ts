import { describe, expect, it } from "vitest";
import {
  CSV_TEMPLATE_BOM,
  USER_IMPORT_CSV_TEMPLATE,
  buildImportCsvTemplateBody,
  buildImportCsvTemplateHeaders,
} from "./importCsvTemplateRouteModel";

describe("importCsvTemplateRouteModel", () => {
  it("builds the CSV template body with a UTF-8 BOM", () => {
    expect(CSV_TEMPLATE_BOM).toBe("\uFEFF");
    expect(USER_IMPORT_CSV_TEMPLATE).toContain("email,name,role,daily_quota");
    expect(USER_IMPORT_CSV_TEMPLATE).toContain("zhangsan@example.com,张三,presales,20");
    expect(buildImportCsvTemplateBody()).toBe(`${CSV_TEMPLATE_BOM}${USER_IMPORT_CSV_TEMPLATE}`);
  });

  it("builds CSV download headers", () => {
    expect(buildImportCsvTemplateHeaders()).toEqual({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="users-template.csv"',
      "Cache-Control": "no-store",
    });
  });
});
