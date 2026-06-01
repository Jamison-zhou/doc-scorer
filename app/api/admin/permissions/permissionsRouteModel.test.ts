import { describe, expect, it } from "vitest";
import {
  buildRemovedPermissionsBody,
  getRemovedPermissionsStatus,
} from "./permissionsRouteModel";

describe("permissions route model", () => {
  it("builds the removed endpoint status and body", () => {
    expect(getRemovedPermissionsStatus()).toBe(410);
    expect(buildRemovedPermissionsBody()).toEqual({
      error: "REMOVED",
      message: "权限矩阵 API 已删除，权限现在硬编码在 lib/platform/permissions.ts",
    });
  });
});
