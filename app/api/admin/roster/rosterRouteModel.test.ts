import { describe, expect, it } from "vitest";
import {
  buildRosterBatchCreateData,
  buildRosterBatchSuccessBody,
  buildRosterCreateData,
  buildRosterInvalidInputBody,
  buildRosterInvalidJsonBody,
  buildRosterListBody,
  buildRosterListQuery,
  buildRosterSingleSuccessBody,
  parseRosterCreateBody,
} from "./rosterRouteModel";

describe("admin roster route model", () => {
  it("builds the list query and response body", () => {
    expect(buildRosterListQuery()).toEqual({
      orderBy: [{ department: "asc" }, { name: "asc" }],
      select: {
        id: true,
        department: true,
        name: true,
        is_active: true,
        created_at: true,
        user: { select: { id: true, email: true, name: true, last_login_at: true } },
      },
    });

    const item = {
      id: "roster_1",
      department: "售前",
      name: "张三",
      is_active: true,
      created_at: new Date("2026-05-31T00:00:00.000Z"),
      user: null,
    };
    expect(buildRosterListBody([item])).toEqual({ items: [item] });
  });

  it("builds common roster error bodies", () => {
    expect(buildRosterInvalidJsonBody()).toEqual({
      error: "INVALID_INPUT",
      message: "body must be JSON",
    });
    expect(buildRosterInvalidInputBody("bad rows")).toEqual({
      error: "INVALID_INPUT",
      message: "bad rows",
    });
  });

  it("parses and trims a single create body", () => {
    expect(parseRosterCreateBody({ department: " 售前 ", name: " 张三 " })).toEqual({
      ok: true,
      mode: "single",
      data: { department: "售前", name: "张三" },
    });
  });

  it("parses and trims a batch create body", () => {
    expect(parseRosterCreateBody({
      rows: [
        { department: " 售前 ", name: " 张三 " },
        { department: " 研发 ", name: " 李四 " },
      ],
    })).toEqual({
      ok: true,
      mode: "batch",
      rows: [
        { department: "售前", name: "张三" },
        { department: "研发", name: "李四" },
      ],
    });
  });

  it("returns invalid-input bodies for bad single or batch input", () => {
    const single = parseRosterCreateBody({ department: "", name: "张三" });
    expect(single.ok).toBe(false);
    if (!single.ok) {
      expect(single.status).toBe(400);
      expect(single.body.error).toBe("INVALID_INPUT");
      expect(single.body.message).toBeTypeOf("string");
    }

    const batch = parseRosterCreateBody({ rows: [] });
    expect(batch.ok).toBe(false);
    if (!batch.ok) {
      expect(batch.status).toBe(400);
      expect(batch.body.error).toBe("INVALID_INPUT");
      expect(batch.body.message).toBeTypeOf("string");
    }
  });

  it("builds create payloads and success bodies", () => {
    const row = { department: "售前", name: "张三" };

    expect(buildRosterCreateData(row)).toEqual({
      department: "售前",
      name: "张三",
      is_active: true,
    });
    expect(buildRosterBatchCreateData([row])).toEqual([{
      department: "售前",
      name: "张三",
      is_active: true,
    }]);
    expect(buildRosterSingleSuccessBody("roster_1")).toEqual({ ok: true, id: "roster_1" });
    expect(buildRosterBatchSuccessBody(3)).toEqual({ ok: true, created: 3 });
  });
});

