import { describe, expect, it } from "vitest";
import {
  buildForceLogoutCheckForcedBody,
  buildForceLogoutCheckMissingSecretBody,
  buildForceLogoutCheckSuccessBody,
  buildForceLogoutCheckTokenOptions,
  buildForceLogoutCheckUnauthorizedBody,
  getForceLogoutCheckIdentity,
  getForceLogoutCheckSecret,
} from "./forceLogoutCheckRouteModel";

describe("forceLogoutCheckRouteModel", () => {
  it("selects auth secrets with NEXTAUTH priority", () => {
    expect(getForceLogoutCheckSecret({ NEXTAUTH_SECRET: "next", AUTH_SECRET: "auth" })).toBe("next");
    expect(getForceLogoutCheckSecret({ NEXTAUTH_SECRET: "", AUTH_SECRET: "auth" })).toBe("auth");
    expect(getForceLogoutCheckSecret({})).toBeUndefined();
  });

  it("builds token options with production secure-cookie flag", () => {
    const req = new Request("http://localhost/api/auth/force-logout-check");
    expect(buildForceLogoutCheckTokenOptions(req, "secret", "production")).toEqual({
      req,
      secret: "secret",
      secureCookie: true,
    });
    expect(buildForceLogoutCheckTokenOptions(req, "secret", "test")).toMatchObject({
      secureCookie: false,
    });
  });

  it("validates token identity", () => {
    expect(getForceLogoutCheckIdentity({ uid: "user_1", iat: 123 })).toEqual({
      ok: true,
      userId: "user_1",
      iat: 123,
    });
    expect(getForceLogoutCheckIdentity({ uid: "user_1", iat: "bad" })).toEqual({
      ok: false,
      status: 401,
      body: buildForceLogoutCheckUnauthorizedBody(),
    });
    expect(getForceLogoutCheckIdentity(null)).toEqual({
      ok: false,
      status: 401,
      body: buildForceLogoutCheckUnauthorizedBody(),
    });
  });

  it("builds response bodies", () => {
    expect(buildForceLogoutCheckMissingSecretBody()).toEqual({ ok: false });
    expect(buildForceLogoutCheckUnauthorizedBody()).toEqual({ ok: false });
    expect(buildForceLogoutCheckForcedBody()).toEqual({ ok: false, forced: true });
    expect(buildForceLogoutCheckSuccessBody()).toEqual({ ok: true });
  });
});
