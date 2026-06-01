import { describe, expect, it } from "vitest";
import {
  buildRosterDetailInvalidInputBody,
  buildRosterDetailInvalidJsonBody,
  buildRosterDetailNotFoundBody,
  buildRosterDetailSoftDeleteData,
  buildRosterDetailSoftDeleteSuccessBody,
  buildRosterDetailSuccessBody,
  getRosterDeleteMode,
  parseRosterPatchBody,
} from "./rosterDetailRouteModel";

describe("admin roster detail route model", () => {
  it("builds small error and success bodies", () => {
    expect(buildRosterDetailInvalidJsonBody()).toEqual({ error: "INVALID_INPUT" });
    expect(buildRosterDetailInvalidInputBody("bad patch")).toEqual({
      error: "INVALID_INPUT",
      message: "bad patch",
    });
    expect(buildRosterDetailNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildRosterDetailSuccessBody()).toEqual({ ok: true });
    expect(buildRosterDetailSoftDeleteSuccessBody()).toEqual({ ok: true, soft: true });
  });

  it("parses and trims patch input", () => {
    expect(parseRosterPatchBody({
      department: " 售前 ",
      name: " 张三 ",
      is_active: false,
    })).toEqual({
      ok: true,
      data: {
        department: "售前",
        name: "张三",
        is_active: false,
      },
    });
  });

  it("rejects empty or invalid patch input", () => {
    const empty = parseRosterPatchBody({});
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.status).toBe(400);
      expect(empty.body).toEqual(buildRosterDetailInvalidInputBody("no fields to update"));
    }

    const invalid = parseRosterPatchBody({ department: "", name: "张三" });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.status).toBe(400);
      expect(invalid.body.error).toBe("INVALID_INPUT");
      expect(invalid.body.message).toBeTypeOf("string");
    }
  });

  it("selects soft delete only for already-bound roster rows", () => {
    expect(getRosterDeleteMode({ user_id: "user_1" })).toBe("soft");
    expect(getRosterDeleteMode({ user_id: null })).toBe("hard");
  });

  it("builds the soft-delete update payload", () => {
    expect(buildRosterDetailSoftDeleteData()).toEqual({ is_active: false });
  });
});

