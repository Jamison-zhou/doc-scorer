import { describe, expect, it } from "vitest";
import {
  buildUserDetailDeleteConfirmMessage,
  buildUserDetailNamePatch,
  buildUserDetailQuotaPatch,
  formatUserDetailDate,
  getUserDetailContact,
  getUserDetailRoleLabel,
  parseUserDetailResetPassword,
} from "./userDetailHeaderModel";

describe("userDetailHeaderModel", () => {
  it("maps current and legacy roles to display labels", () => {
    expect(getUserDetailRoleLabel("admin")).toBe("管理员");
    expect(getUserDetailRoleLabel("director")).toBe("总监");
    expect(getUserDetailRoleLabel("pm")).toBe("PM");
    expect(getUserDetailRoleLabel("product")).toBe("PM");
    expect(getUserDetailRoleLabel("product_new")).toBe("PM");
    expect(getUserDetailRoleLabel("region_pm")).toBe("PM");
    expect(getUserDetailRoleLabel("standards_pm")).toBe("PM");
    expect(getUserDetailRoleLabel("presales")).toBe("售前");
  });

  it("formats contact and full local timestamps for the header", () => {
    expect(getUserDetailContact({ email: "u@example.com", phone: "13812345678" })).toBe("u@example.com");
    expect(getUserDetailContact({ email: null, phone: "13812345678" })).toBe("13812345678");
    expect(getUserDetailContact({ email: null, phone: null })).toBe("(无)");
    expect(formatUserDetailDate(new Date(2026, 4, 31, 8, 5))).toBe("2026-05-31 08:05");
  });

  it("builds name and quota patch payloads only when valid values changed", () => {
    expect(buildUserDetailNamePatch(" 李四 ", "张三")).toEqual({ name: "李四" });
    expect(buildUserDetailNamePatch(" 张三 ", "张三")).toBeNull();
    expect(buildUserDetailNamePatch("   ", "张三")).toBeNull();

    expect(buildUserDetailQuotaPatch(100, 20)).toEqual({ daily_quota: 100 });
    expect(buildUserDetailQuotaPatch(20, 20)).toBeNull();
    expect(buildUserDetailQuotaPatch(null, 20)).toBeNull();
    expect(buildUserDetailQuotaPatch(Number.NaN, 20)).toBeNull();
  });

  it("builds destructive action copy and parses reset-password responses", () => {
    expect(buildUserDetailDeleteConfirmMessage({ name: "张三", email: "a@example.com" })).toBe(
      "确定停用 张三 (a@example.com) ?\n用户将无法登录,数据保留。",
    );
    expect(buildUserDetailDeleteConfirmMessage({ name: "张三", email: null })).toBe(
      "确定停用 张三 (null) ?\n用户将无法登录,数据保留。",
    );
    expect(parseUserDetailResetPassword({ initial_password: "Temp1234" })).toBe("Temp1234");
    expect(parseUserDetailResetPassword({ initial_password: 123 })).toBeNull();
    expect(parseUserDetailResetPassword({})).toBeNull();
  });
});
