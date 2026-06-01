import { describe, expect, it } from "vitest";
import {
  canShowAdminSidebarItem,
  filterAdminSidebarGroups,
  formatAdminSidebarCount,
  getAdminSidebarCounts,
  isAdminSidebarItemActive,
  getAdminSystemStatusView,
} from "./adminSidebarModel";

describe("adminSidebarModel", () => {
  it("formats sidebar counts with the existing compact thousand suffix", () => {
    expect(formatAdminSidebarCount(999)).toBe("999");
    expect(formatAdminSidebarCount(1000)).toBe("1.0k");
    expect(formatAdminSidebarCount(1540)).toBe("1.5k");
  });

  it("detects active sidebar links with /admin requiring an exact match", () => {
    expect(isAdminSidebarItemActive("/admin", "/admin")).toBe(true);
    expect(isAdminSidebarItemActive("/admin/users", "/admin")).toBe(false);
    expect(isAdminSidebarItemActive("/admin/users/1", "/admin/users")).toBe(true);
    expect(isAdminSidebarItemActive("/admin/users", "/admin/users")).toBe(true);
    expect(isAdminSidebarItemActive("/admin/user-settings", "/admin/users")).toBe(false);
    expect(isAdminSidebarItemActive("/admin/users", undefined)).toBe(false);
  });

  it("filters sidebar groups by permissions while admin sees every item", () => {
    const groups = [
      {
        group: "运营",
        items: [
          { id: "users", permission: "module:users" },
          { id: "logs", permission: "module:runlogs" },
        ],
      },
      {
        group: "公开",
        items: [{}],
      },
    ];

    expect(canShowAdminSidebarItem("admin", [], "module:users")).toBe(true);
    expect(canShowAdminSidebarItem("pm", ["module:users"], "module:users")).toBe(true);
    expect(canShowAdminSidebarItem("pm", [], undefined)).toBe(true);
    expect(canShowAdminSidebarItem("pm", [], "module:users")).toBe(false);
    expect(filterAdminSidebarGroups(groups, ["module:users"], "pm")).toEqual([
      { group: "运营", items: [{ id: "users", permission: "module:users" }] },
      { group: "公开", items: [{}] },
    ]);
  });

  it("normalizes async sidebar counts before they are loaded", () => {
    expect(getAdminSidebarCounts(undefined)).toEqual({
      loaded: false,
      counts: { users: 0, runs: 0, casesDraft: 0 },
    });
    expect(getAdminSidebarCounts({ users: 3, runs: 12, casesDraft: 1 })).toEqual({
      loaded: true,
      counts: { users: 3, runs: 12, casesDraft: 1 },
    });
  });

  it("maps health responses to footer label and dot color", () => {
    expect(getAdminSystemStatusView({ db: "down", ok: true })).toEqual({
      label: "数据库离线",
      dotColor: "var(--high)",
    });
    expect(getAdminSystemStatusView({ ok: true, db: "ok", queue: { active: 1, pending: 0 } })).toEqual({
      label: "检测中",
      dotColor: "var(--warn)",
    });
    expect(getAdminSystemStatusView({ ok: true, db: "ok", queue: null })).toEqual({
      label: "服务正常",
      dotColor: "var(--ok)",
    });
    expect(getAdminSystemStatusView({ ok: false, db: "ok" })).toEqual({
      label: "服务异常",
      dotColor: "var(--high)",
    });
  });
});
