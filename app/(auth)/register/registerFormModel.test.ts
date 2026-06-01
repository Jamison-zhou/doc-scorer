import { describe, expect, it } from "vitest";
import {
  buildRegisterPayload,
  normalizeAccount,
  passwordStrengthCount,
  registerSchema,
} from "./registerFormModel";

describe("registerFormModel", () => {
  it("normalizes email accounts and preserves phone accounts", () => {
    expect(normalizeAccount(" User@Example.COM ")).toBe("user@example.com");
    expect(normalizeAccount(" 13812345678 ")).toBe("13812345678");
  });

  it("counts password strength rules", () => {
    expect(passwordStrengthCount("")).toBe(0);
    expect(passwordStrengthCount("abcdefgh")).toBe(2);
    expect(passwordStrengthCount("12345678")).toBe(2);
    expect(passwordStrengthCount("abc12345")).toBe(3);
  });

  it("validates account, department, name, and matching passwords", () => {
    expect(registerSchema.safeParse({
      account: "user@example.com",
      password: "abc12345",
      confirm: "abc12345",
      department: "销售部",
      name: "张三",
    }).success).toBe(true);

    expect(registerSchema.safeParse({
      account: "not-an-account",
      password: "abc12345",
      confirm: "abc12345",
      department: "销售部",
      name: "张三",
    }).success).toBe(false);

    expect(registerSchema.safeParse({
      account: "user@example.com",
      password: "abc12345",
      confirm: "abc12346",
      department: "销售部",
      name: "张三",
    }).success).toBe(false);
  });

  it("builds the API payload from form values", () => {
    expect(buildRegisterPayload({
      account: " User@Example.COM ",
      password: "abc12345",
      confirm: "abc12345",
      department: "销售部",
      name: " 张三 ",
    })).toEqual({
      account: "user@example.com",
      password: "abc12345",
      department: "销售部",
      name: "张三",
    });
  });
});
