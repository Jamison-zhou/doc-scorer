import { describe, expect, it } from "vitest";
import {
  buildPasswordBadOldBody,
  buildPasswordInvalidInputBody,
  buildPasswordInvalidJsonBody,
  buildPasswordNotFoundBody,
  buildPasswordSameBody,
  buildPasswordSuccessBody,
  buildPasswordUnauthorizedBody,
  buildPasswordUpdateData,
  isSamePasswordInput,
  parsePasswordBody,
} from "./passwordRouteModel";

describe("me password route model", () => {
  it("parses valid password-change input", () => {
    expect(parsePasswordBody({ oldPassword: "OldPass1", newPassword: "NewPass1" })).toEqual({
      ok: true,
      data: { oldPassword: "OldPass1", newPassword: "NewPass1" },
    });
  });

  it("returns first validation message for invalid input", () => {
    expect(parsePasswordBody({ oldPassword: "", newPassword: "NewPass1" })).toEqual({
      ok: false,
      status: 400,
      body: buildPasswordInvalidInputBody("请输入旧密码"),
    });

    expect(parsePasswordBody({ oldPassword: "OldPass1", newPassword: "short1" })).toEqual({
      ok: false,
      status: 400,
      body: buildPasswordInvalidInputBody("密码至少 8 位且含字母+数字"),
    });
  });

  it("builds small password error and success bodies", () => {
    expect(buildPasswordInvalidJsonBody()).toEqual({
      error: "INVALID_INPUT",
      message: "body must be JSON",
    });
    expect(buildPasswordSameBody()).toEqual({
      error: "SAME",
      message: "新密码不能跟旧密码相同",
    });
    expect(buildPasswordUnauthorizedBody()).toEqual({ error: "UNAUTHORIZED" });
    expect(buildPasswordNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildPasswordBadOldBody()).toEqual({
      error: "BAD_OLD",
      message: "旧密码不正确",
    });
    expect(buildPasswordSuccessBody()).toEqual({ ok: true });
  });

  it("checks same-password input before bcrypt work", () => {
    expect(isSamePasswordInput("OldPass1", "OldPass1")).toBe(true);
    expect(isSamePasswordInput("OldPass1", "NewPass1")).toBe(false);
  });

  it("builds the password update payload", () => {
    expect(buildPasswordUpdateData("hash_123")).toEqual({
      password_hash: "hash_123",
      password_must_change: false,
    });
  });
});

