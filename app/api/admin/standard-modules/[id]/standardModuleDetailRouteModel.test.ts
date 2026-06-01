import { describe, expect, it } from "vitest";
import {
  buildStandardModuleDetailResponseBody,
  buildStandardModuleInvalidInputBody,
  buildStandardModuleNotFoundBody,
  buildStandardModuleUpdateBody,
  buildStandardModuleUpdateData,
  parseStandardModulePatchBody,
} from "./standardModuleDetailRouteModel";

describe("admin standard-module detail route model", () => {
  it("serializes promoted_at for detail responses", () => {
    const standardModule = {
      id: "mod-1",
      name: "Payment",
      promoted_at: new Date("2026-05-31T00:00:00.000Z"),
      candidate: null,
    };

    expect(buildStandardModuleDetailResponseBody(standardModule)).toEqual({
      module: {
        ...standardModule,
        promoted_at: "2026-05-31T00:00:00.000Z",
      },
    });
  });

  it("builds stable error bodies", () => {
    expect(buildStandardModuleNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildStandardModuleInvalidInputBody("body must be JSON")).toEqual({
      error: "INVALID_INPUT",
      message: "body must be JSON",
    });
  });

  it("validates PATCH body and preserves the current message", () => {
    expect(parseStandardModulePatchBody({ is_active: true })).toEqual({ ok: true, isActive: true });
    expect(parseStandardModulePatchBody({ is_active: false })).toEqual({ ok: true, isActive: false });
    expect(parseStandardModulePatchBody({ is_active: "true" })).toEqual({
      ok: false,
      body: buildStandardModuleInvalidInputBody("is_active must be boolean"),
    });
    expect(parseStandardModulePatchBody(null)).toEqual({
      ok: false,
      body: buildStandardModuleInvalidInputBody("is_active must be boolean"),
    });
  });

  it("builds update data and update response bodies", () => {
    const updated = { id: "mod-1", is_active: false };

    expect(buildStandardModuleUpdateData(false)).toEqual({ is_active: false });
    expect(buildStandardModuleUpdateBody(updated)).toEqual({
      ok: true,
      module: updated,
    });
  });
});
