import { describe, expect, it } from "vitest";
import {
  buildAvatarReadFailedBody,
  buildAvatarReadHeaders,
  buildAvatarReadNotFoundBody,
  buildAvatarReadUnauthorizedBody,
  getAvatarReadAccessBlocker,
} from "./avatarReadRouteModel";

describe("avatarReadRouteModel", () => {
  it("builds common error bodies", () => {
    expect(buildAvatarReadUnauthorizedBody()).toEqual({ error: "UNAUTHORIZED" });
    expect(buildAvatarReadNotFoundBody()).toEqual({ error: "NOT_FOUND" });
    expect(buildAvatarReadFailedBody()).toEqual({ error: "READ_FAILED" });
  });

  it("allows users to read their own avatar", () => {
    expect(
      getAvatarReadAccessBlocker({
        targetUserId: "user_1",
        sessionUserId: "user_1",
        role: "user",
        permissions: [],
      }),
    ).toBeNull();
  });

  it("allows admins and user/case readers to read other avatars", () => {
    expect(
      getAvatarReadAccessBlocker({
        targetUserId: "user_2",
        sessionUserId: "admin_1",
        role: "admin",
        permissions: [],
      }),
    ).toBeNull();
    expect(
      getAvatarReadAccessBlocker({
        targetUserId: "user_2",
        sessionUserId: "user_1",
        role: "user",
        permissions: ["module:users"],
      }),
    ).toBeNull();
    expect(
      getAvatarReadAccessBlocker({
        targetUserId: "user_2",
        sessionUserId: "user_1",
        role: "user",
        permissions: ["module:cases"],
      }),
    ).toBeNull();
  });

  it("blocks users without permission from reading other avatars", () => {
    expect(
      getAvatarReadAccessBlocker({
        targetUserId: "user_2",
        sessionUserId: "user_1",
        role: "user",
        permissions: [],
      }),
    ).toEqual({ status: 403, body: { error: "FORBIDDEN" } });
  });

  it("builds image response headers by avatar extension", () => {
    expect(buildAvatarReadHeaders("png")).toEqual({
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=60",
    });
    expect(buildAvatarReadHeaders("jpg")).toMatchObject({
      "Content-Type": "image/jpeg",
    });
  });
});
