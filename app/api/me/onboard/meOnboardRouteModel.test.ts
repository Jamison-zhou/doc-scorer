import { describe, expect, it } from "vitest";
import {
  buildOnboardSuccessBody,
  buildOnboardUnauthorizedBody,
  buildOnboardUpdateManyArgs,
  getOnboardUnauthorizedStatus,
  getOnboardUserId,
} from "./meOnboardRouteModel";

describe("me onboard route model", () => {
  it("extracts the current user id from the session", () => {
    expect(getOnboardUserId(null)).toBeNull();
    expect(getOnboardUserId({ user: {} })).toBeNull();
    expect(getOnboardUserId({ user: { id: "user_1" } })).toBe("user_1");
  });

  it("builds the unauthorized response", () => {
    expect(getOnboardUnauthorizedStatus()).toBe(401);
    expect(buildOnboardUnauthorizedBody()).toEqual({ error: "UNAUTHORIZED" });
  });

  it("builds the idempotent updateMany args", () => {
    const now = new Date("2026-05-31T00:00:00.000Z");

    expect(buildOnboardUpdateManyArgs("user_1", now)).toEqual({
      where: { id: "user_1", onboarded_at: null },
      data: { onboarded_at: now },
    });
  });

  it("builds the success body", () => {
    expect(buildOnboardSuccessBody()).toEqual({ ok: true });
  });
});
