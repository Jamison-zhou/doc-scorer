import { describe, expect, it } from "vitest";
import {
  ADMIN_TOP_BAR_PERIODS,
  ADMIN_TOP_BAR_SEARCH_TITLE,
  deriveAdminSectionName,
  getAdminAvatarText,
  isAdminTopBarActivePeriod,
} from "./adminTopBarModel";

describe("adminTopBarModel", () => {
  it("derives the displayed admin section from the current path", () => {
    expect(deriveAdminSectionName("")).toBe("概览");
    expect(deriveAdminSectionName("/admin")).toBe("概览");
    expect(deriveAdminSectionName("/admin/users")).toBe("用户管理");
    expect(deriveAdminSectionName("/admin/standard-modules")).toBe("标准系统");
    expect(deriveAdminSectionName("/admin/cases/case-1")).toBe("case-1");
  });

  it("builds the two-character avatar fallback from name, email, or placeholder", () => {
    expect(getAdminAvatarText("张三", "pm@example.com")).toBe("张三");
    expect(getAdminAvatarText("", "pm@example.com")).toBe("PM");
    expect(getAdminAvatarText("", "")).toBe("?");
  });

  it("keeps top range pills and active month state stable", () => {
    expect(ADMIN_TOP_BAR_PERIODS).toEqual(["本周", "本月", "本季"]);
    expect(isAdminTopBarActivePeriod("本月")).toBe(true);
    expect(isAdminTopBarActivePeriod("本周")).toBe(false);
    expect(isAdminTopBarActivePeriod("本季")).toBe(false);
  });

  it("keeps the global search hint stable", () => {
    expect(ADMIN_TOP_BAR_SEARCH_TITLE).toBe("全局搜索 (⌘K / Ctrl+K)");
  });
});
