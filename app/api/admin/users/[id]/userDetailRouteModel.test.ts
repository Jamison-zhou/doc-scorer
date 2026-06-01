import { describe, expect, it } from "vitest";
import {
  buildDeleteUserData,
  buildDeleteUserResponse,
  buildUserDetailResponse,
  getUserPatchBlocker,
  isPrismaRecordNotFoundError,
  patchUserSchema,
  shouldForceLogoutAfterUserPatch,
} from "./userDetailRouteModel";

describe("admin user detail route model", () => {
  it("validates patch input", () => {
    expect(patchUserSchema.safeParse({ role: "admin", daily_quota: null, is_active: true, name: "Admin" }).success).toBe(
      true,
    );
    expect(patchUserSchema.safeParse({ role: "unknown" }).success).toBe(false);
  });

  it("wraps detail and delete response bodies", () => {
    const user = { id: "u1", email: "user@example.com" };

    expect(buildUserDetailResponse(user)).toEqual({ user });
    expect(buildDeleteUserResponse()).toEqual({ ok: true });
  });

  it("blocks empty patches and self-protection violations", () => {
    expect(getUserPatchBlocker({ targetUserId: "u1", sessionUser: { id: "admin", role: "admin" }, data: {} })).toEqual({
      status: 400,
      body: { error: "INVALID_INPUT", message: "no fields to update" },
    });
    expect(
      getUserPatchBlocker({
        targetUserId: "admin",
        sessionUser: { id: "admin", role: "admin" },
        data: { role: "presales" },
      }),
    ).toEqual({
      status: 400,
      body: { error: "SELF_GUARD", message: "不能修改自己的角色" },
    });
    expect(
      getUserPatchBlocker({
        targetUserId: "admin",
        sessionUser: { id: "admin", role: "admin" },
        data: { is_active: false },
      }),
    ).toEqual({
      status: 400,
      body: { error: "SELF_GUARD", message: "不能停用自己" },
    });
    expect(
      getUserPatchBlocker({
        targetUserId: "u1",
        sessionUser: { id: "admin", role: "admin" },
        data: { role: "presales" },
      }),
    ).toBeNull();
  });

  it("detects force logout and soft-delete payloads", () => {
    expect(shouldForceLogoutAfterUserPatch({ is_active: false })).toBe(true);
    expect(shouldForceLogoutAfterUserPatch({ is_active: true })).toBe(false);
    expect(shouldForceLogoutAfterUserPatch({ name: "User" })).toBe(false);
    expect(buildDeleteUserData()).toEqual({ is_active: false });
  });

  it("detects Prisma record-not-found errors", () => {
    expect(isPrismaRecordNotFoundError({ code: "P2025" })).toBe(true);
    expect(isPrismaRecordNotFoundError({ code: "P2002" })).toBe(false);
    expect(isPrismaRecordNotFoundError(new Error("boom"))).toBe(false);
  });
});
