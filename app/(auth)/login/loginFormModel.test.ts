import { describe, expect, it } from "vitest";
import {
  buildLoginCredentials,
  loginSchema,
  mapLoginError,
  normalizeLoginAccount,
} from "./loginFormModel";

describe("loginFormModel", () => {
  it("validates email or phone accounts and minimum password length", () => {
    expect(loginSchema.safeParse({ account: "user@example.com", password: "123456" }).success).toBe(true);
    expect(loginSchema.safeParse({ account: "13812345678", password: "123456" }).success).toBe(true);
    expect(loginSchema.safeParse({ account: "not-an-account", password: "123456" }).success).toBe(false);
    expect(loginSchema.safeParse({ account: "user@example.com", password: "12345" }).success).toBe(false);
  });

  it("normalizes email accounts and preserves phone accounts", () => {
    expect(normalizeLoginAccount(" User@Example.COM ")).toBe("user@example.com");
    expect(normalizeLoginAccount(" 13812345678 ")).toBe("13812345678");
  });

  it("maps NextAuth and lockout errors to user-facing copy", () => {
    expect(mapLoginError("CredentialsSignin")).toBe("账号或密码不正确。");
    expect(mapLoginError("ACCOUNT_LOCKED:120001")).toBe("账号已锁定,约 3 分钟后再试,或联系管理员。");
    expect(mapLoginError("error=ACCOUNT_LOCKED:0")).toBe("账号已锁定,请稍后再试,或联系管理员。");
    expect(mapLoginError("登录请求失败,请重试。")).toBe("登录请求失败,请重试。");
  });

  it("builds credentials sign-in options from form values", () => {
    expect(buildLoginCredentials({
      account: " User@Example.COM ",
      password: "secret1",
    }, "/admin")).toEqual({
      email: "user@example.com",
      password: "secret1",
      redirect: false,
      callbackUrl: "/admin",
    });
  });
});
