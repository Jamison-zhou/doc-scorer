import { describe, it, expect } from "vitest";
import type { Role, UserRow } from "./userTableTypes";
import { countUsers, filterUsers, formatRelative, normalizeRoleForSelect } from "./userTableModel";

function user(overrides: Partial<UserRow> & { id: string; role: Role }): UserRow {
  return {
    email: `${overrides.id}@example.com`,
    phone: null,
    name: `用户 ${overrides.id}`,
    is_active: true,
    daily_quota: 20,
    last_login_at: null,
    created_at: "2026-05-01T00:00:00",
    ...overrides,
  };
}

const users = [
  user({ id: "admin", role: "admin", name: "管理员", is_active: true }),
  user({ id: "pm", role: "pm", name: "产品经理", is_active: true }),
  user({ id: "legacy", role: "product_new", name: "旧产品", is_active: false }),
  user({ id: "sales", role: "presales", name: "售前同事", email: "sales@example.com", is_active: true }),
];

describe("userTableModel", () => {
  it("counts users by role and status", () => {
    expect(countUsers(users)).toMatchObject({
      all: 4,
      admin: 1,
      pm: 1,
      product_new: 1,
      presales: 1,
      active: 3,
      disabled: 1,
    });
  });

  it("filters users by role, status, name, and email", () => {
    expect(filterUsers(users, { roleFilter: "pm", statusFilter: "all", query: "" }).map((u) => u.id)).toEqual(["pm"]);
    expect(filterUsers(users, { roleFilter: "all", statusFilter: "disabled", query: "" }).map((u) => u.id)).toEqual(["legacy"]);
    expect(filterUsers(users, { roleFilter: "all", statusFilter: "all", query: "售前" }).map((u) => u.id)).toEqual(["sales"]);
    expect(filterUsers(users, { roleFilter: "all", statusFilter: "all", query: "sales@" }).map((u) => u.id)).toEqual(["sales"]);
  });

  it("normalizes legacy product roles to PM for the selector", () => {
    expect(normalizeRoleForSelect("product")).toBe("pm");
    expect(normalizeRoleForSelect("product_new")).toBe("pm");
    expect(normalizeRoleForSelect("region_pm")).toBe("pm");
    expect(normalizeRoleForSelect("standards_pm")).toBe("pm");
    expect(normalizeRoleForSelect("admin")).toBe("admin");
  });

  it("formats relative timestamps with an injected current time", () => {
    const now = new Date("2026-05-30T12:00:00").getTime();

    expect(formatRelative("2026-05-30T11:59:30", now)).toBe("刚刚");
    expect(formatRelative("2026-05-30T11:30:00", now)).toBe("30 分钟前");
    expect(formatRelative("2026-05-30T09:05:00", now)).toBe("今天 09:05");
    expect(formatRelative("2026-05-29T10:20:00", now)).toBe("昨天 10:20");
    expect(formatRelative("2026-05-20T10:20:00", now)).toBe("10 天前");
    expect(formatRelative("2026-04-20T10:20:00", now)).toBe("2026-04-20");
  });
});
