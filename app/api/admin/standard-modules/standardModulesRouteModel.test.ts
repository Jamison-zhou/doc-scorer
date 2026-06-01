import { describe, expect, it } from "vitest";
import {
  buildStandardModulesListBody,
  buildStandardModulesListQuery,
  buildStandardModulesWhere,
  mapStandardModuleRow,
  parseStandardModuleActiveParam,
} from "./standardModulesRouteModel";

describe("admin standard-modules route model", () => {
  it("parses active filters", () => {
    expect(parseStandardModuleActiveParam("true")).toBe(true);
    expect(parseStandardModuleActiveParam("false")).toBe(false);
    expect(parseStandardModuleActiveParam("all")).toBeNull();
    expect(parseStandardModuleActiveParam(null)).toBeNull();
  });

  it("builds where filters from active query", () => {
    expect(buildStandardModulesWhere("true")).toEqual({ is_active: true });
    expect(buildStandardModulesWhere("false")).toEqual({ is_active: false });
    expect(buildStandardModulesWhere(null)).toEqual({});
    expect(buildStandardModulesWhere("bad")).toEqual({});
  });

  it("builds the list query", () => {
    expect(buildStandardModulesListQuery({ is_active: true })).toEqual({
      where: { is_active: true },
      orderBy: { usage_count: "desc" },
      select: {
        id: true,
        name: true,
        version: true,
        description: true,
        is_active: true,
        promoted_at: true,
        promoted_by: true,
        usage_count: true,
        last_used_at: true,
        owner: { select: { id: true, name: true } },
        candidate: { select: { topic: true } },
      },
    });
  });

  it("serializes module rows", () => {
    expect(mapStandardModuleRow({
      id: "module_1",
      name: "预约点餐",
      version: "1.0.0",
      description: "desc",
      is_active: true,
      promoted_at: new Date("2026-05-31T00:00:00.000Z"),
      promoted_by: "admin_1",
      usage_count: 8,
      last_used_at: new Date("2026-05-31T01:00:00.000Z"),
      owner: { id: "admin_1", name: "管理员" },
      candidate: { topic: "booking" },
    })).toEqual({
      id: "module_1",
      name: "预约点餐",
      version: "1.0.0",
      description: "desc",
      is_active: true,
      promoted_at: "2026-05-31T00:00:00.000Z",
      promoted_by: "admin_1",
      candidate_topic: "booking",
      usage_count: 8,
      last_used_at: "2026-05-31T01:00:00.000Z",
      owner_name: "管理员",
    });
  });

  it("serializes nullable owner, candidate, and last-used fields", () => {
    const row = mapStandardModuleRow({
      id: "module_2",
      name: "支付",
      version: "1.0.0",
      description: null,
      is_active: false,
      promoted_at: new Date("2026-05-31T00:00:00.000Z"),
      promoted_by: null,
      usage_count: 0,
      last_used_at: null,
      owner: null,
      candidate: null,
    });

    expect(row.candidate_topic).toBeNull();
    expect(row.last_used_at).toBeNull();
    expect(row.owner_name).toBeNull();
  });

  it("builds the list response body", () => {
    const row = {
      id: "module_1",
      name: "预约点餐",
      version: "1.0.0",
      description: "desc",
      is_active: true,
      promoted_at: new Date("2026-05-31T00:00:00.000Z"),
      promoted_by: "admin_1",
      usage_count: 8,
      last_used_at: null,
      owner: null,
      candidate: null,
    };

    expect(buildStandardModulesListBody([row])).toEqual({
      items: [mapStandardModuleRow(row)],
    });
  });
});

