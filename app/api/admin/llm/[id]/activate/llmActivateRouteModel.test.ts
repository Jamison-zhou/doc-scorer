import { describe, expect, it } from "vitest";
import {
  buildLlmActivateArgs,
  buildLlmActivateLookupQuery,
  buildLlmActivateNotFoundBody,
  buildLlmActivateSuccessBody,
  buildLlmDeactivateAllArgs,
  getLlmActivateUpdatedBy,
} from "./llmActivateRouteModel";

describe("llmActivateRouteModel", () => {
  it("builds lookup and activation transaction args", () => {
    expect(buildLlmActivateLookupQuery("llm_1")).toEqual({
      where: { id: "llm_1" },
      select: { id: true },
    });
    expect(buildLlmDeactivateAllArgs()).toEqual({ data: { is_active: false } });
    expect(buildLlmActivateArgs("llm_1", "admin@example.com")).toEqual({
      where: { id: "llm_1" },
      data: { is_active: true, updated_by: "admin@example.com" },
    });
  });

  it("derives updated-by labels", () => {
    expect(getLlmActivateUpdatedBy({ email: "admin@example.com" })).toBe("admin@example.com");
    expect(getLlmActivateUpdatedBy({ email: null })).toBe("admin");
  });

  it("builds response bodies", () => {
    expect(buildLlmActivateNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildLlmActivateSuccessBody()).toEqual({ ok: true });
  });
});
