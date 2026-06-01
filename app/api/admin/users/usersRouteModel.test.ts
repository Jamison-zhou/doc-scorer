import { describe, expect, it } from "vitest";
import {
  INITIAL_PASSWORD_CHARS,
  buildAdminUserCreateData,
  buildAdminUserCreateResponse,
  createUserSchema,
  formatInitialPassword,
  getAdminUserQuota,
  normalizeUserEmail,
} from "./usersRouteModel";

describe("admin users route model", () => {
  it("validates create input and applies role defaults", () => {
    const parsed = createUserSchema.safeParse({
      email: "user@example.com",
      name: "User",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.role).toBe("presales");
      expect(parsed.data.daily_quota).toBeUndefined();
    }

    expect(createUserSchema.safeParse({ email: "bad", name: "User" }).success).toBe(false);
  });

  it("normalizes email addresses", () => {
    expect(normalizeUserEmail(" User@Example.COM ")).toBe("user@example.com");
  });

  it("applies quota defaults based on role and explicit values", () => {
    expect(getAdminUserQuota({ role: "presales", daily_quota: undefined })).toBe(20);
    expect(getAdminUserQuota({ role: "pm", daily_quota: undefined })).toBeNull();
    expect(getAdminUserQuota({ role: "admin", daily_quota: 0 })).toBe(0);
    expect(getAdminUserQuota({ role: "director", daily_quota: null })).toBeNull();
  });

  it("formats initial passwords from bytes using the allowed alphabet", () => {
    const password = formatInitialPassword(Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]));

    expect(password).toBe("abcdefgh");
    expect(password).toHaveLength(8);
    expect([...password].every((char) => INITIAL_PASSWORD_CHARS.includes(char))).toBe(true);
  });

  it("builds create payloads", () => {
    expect(
      buildAdminUserCreateData({
        email: "user@example.com",
        name: "User",
        role: "presales",
        dailyQuota: 20,
        passwordHash: "hash",
      }),
    ).toEqual({
      email: "user@example.com",
      name: "User",
      role: "presales",
      daily_quota: 20,
      password_hash: "hash",
      password_must_change: true,
      is_active: true,
    });
  });

  it("returns generated initial passwords only when password was omitted", () => {
    const user = { id: "u1", email: "user@example.com" };

    expect(buildAdminUserCreateResponse({ user, initialPassword: "abc12345", providedPassword: undefined })).toEqual({
      id: "u1",
      email: "user@example.com",
      initial_password: "abc12345",
    });
    expect(buildAdminUserCreateResponse({ user, initialPassword: "secret123", providedPassword: "secret123" })).toEqual({
      id: "u1",
      email: "user@example.com",
    });
  });
});
