import { describe, expect, it } from "vitest";
import {
  buildResetPasswordNotFoundBody,
  buildResetPasswordSuccessBody,
  buildResetPasswordTargetQuery,
  buildResetPasswordUpdateData,
  getResetPasswordSelfGuard,
} from "./resetPasswordRouteModel";

describe("resetPasswordRouteModel", () => {
  it("blocks admins from resetting their own password", () => {
    expect(getResetPasswordSelfGuard("user_1", "user_1")).toEqual({
      status: 400,
      body: {
        error: "SELF_GUARD",
        message: "不能重置自己的密码,请走自服务改密入口",
      },
    });
    expect(getResetPasswordSelfGuard("user_1", "user_2")).toBeNull();
  });

  it("builds the target-user query", () => {
    expect(buildResetPasswordTargetQuery("user_2")).toEqual({
      where: { id: "user_2" },
      select: { id: true },
    });
  });

  it("builds not-found, update, and success bodies", () => {
    expect(buildResetPasswordNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildResetPasswordUpdateData("hash_1")).toEqual({
      password_hash: "hash_1",
      password_must_change: true,
    });
    expect(buildResetPasswordSuccessBody("Init1234")).toEqual({
      ok: true,
      initial_password: "Init1234",
    });
  });
});
