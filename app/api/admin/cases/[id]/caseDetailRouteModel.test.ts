import { describe, expect, it } from "vitest";
import {
  buildCaseDetailResponse,
  buildCaseUpdateData,
  buildDeleteCaseResponse,
  buildStandardModuleUsageUpdates,
  getStandardModuleChange,
  isPrismaRecordNotFoundError,
} from "./caseDetailRouteModel";

describe("admin case detail route model", () => {
  it("wraps detail and delete response bodies", () => {
    const projectCase = { id: "case-1", title: "项目案例" };

    expect(buildCaseDetailResponse(projectCase)).toEqual({ case: projectCase });
    expect(buildDeleteCaseResponse()).toEqual({ ok: true });
  });

  it("builds update data with the current reviewer", () => {
    expect(
      buildCaseUpdateData(
        {
          title: "更新标题",
          outcome: "standard",
          standard_module_id: "mod-1",
        },
        "user-1",
      ),
    ).toEqual({
      title: "更新标题",
      outcome: "standard",
      standard_module_id: "mod-1",
      reviewer_id: "user-1",
    });
  });

  it("detects standard-module changes only when the field is present and changed", () => {
    expect(getStandardModuleChange("old-mod", {})).toEqual({
      oldModuleId: "old-mod",
      newModuleId: undefined,
      moduleChanged: false,
    });
    expect(getStandardModuleChange("old-mod", { standard_module_id: "old-mod" })).toEqual({
      oldModuleId: "old-mod",
      newModuleId: "old-mod",
      moduleChanged: false,
    });
    expect(getStandardModuleChange("old-mod", { standard_module_id: null })).toEqual({
      oldModuleId: "old-mod",
      newModuleId: null,
      moduleChanged: true,
    });
    expect(getStandardModuleChange(null, { standard_module_id: "new-mod" })).toEqual({
      oldModuleId: null,
      newModuleId: "new-mod",
      moduleChanged: true,
    });
  });

  it("builds standard-module usage update payloads", () => {
    const now = new Date("2026-05-31T00:00:00.000Z");

    expect(
      buildStandardModuleUsageUpdates({
        oldModuleId: "old-mod",
        newModuleId: "new-mod",
        moduleChanged: true,
      }, now),
    ).toEqual([
      { id: "old-mod", data: { usage_count: { decrement: 1 } } },
      { id: "new-mod", data: { usage_count: { increment: 1 }, last_used_at: now } },
    ]);
    expect(
      buildStandardModuleUsageUpdates({
        oldModuleId: "old-mod",
        newModuleId: undefined,
        moduleChanged: false,
      }, now),
    ).toEqual([]);
  });

  it("detects Prisma record-not-found errors", () => {
    expect(isPrismaRecordNotFoundError({ code: "P2025" })).toBe(true);
    expect(isPrismaRecordNotFoundError({ code: "P2002" })).toBe(false);
    expect(isPrismaRecordNotFoundError(new Error("boom"))).toBe(false);
  });
});
