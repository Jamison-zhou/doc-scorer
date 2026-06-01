import { describe, expect, it } from "vitest";
import {
  buildAdminSearchResults,
  formatSearchDate,
  getAdminSearchQuery,
  getOutcomeLabel,
  getRoleLabel,
  getStatusLabel,
  SEARCH_PER_TYPE,
} from "./searchRouteModel";

describe("searchRouteModel", () => {
  it("normalizes query strings and exposes per-type limit", () => {
    expect(SEARCH_PER_TYPE).toBe(5);
    expect(getAdminSearchQuery(new URL("http://localhost/api/admin/search?q=%20abc%20"))).toBe(
      "abc",
    );
    expect(getAdminSearchQuery(new URL("http://localhost/api/admin/search"))).toBe("");
  });

  it("maps role, status, and outcome labels with fallbacks", () => {
    expect(getRoleLabel("admin")).toBe("管理员");
    expect(getRoleLabel("unknown")).toBe("unknown");
    expect(getStatusLabel("completed")).toBe("已完成");
    expect(getStatusLabel("queued")).toBe("排队中");
    expect(getStatusLabel("unknown")).toBe("unknown");
    expect(getOutcomeLabel("standard")).toBe("标准方案");
    expect(getOutcomeLabel("unknown")).toBe("unknown");
  });

  it("formats dates for subtitles", () => {
    expect(formatSearchDate(null)).toBe("");
    expect(formatSearchDate(new Date("2026-05-31T01:02:03Z"))).toMatch(/5月31日|5月31/);
  });

  it("builds combined search results in user, file, run, case order", () => {
    const results = buildAdminSearchResults({
      users: [{ id: "u1", name: "Alice", email: "a@example.com", role: "admin" }],
      files: [
        {
          id: "f1",
          filename: "需求.docx",
          uploaded_at: new Date("2026-05-31T01:02:03Z"),
          user: { name: "Alice" },
        },
      ],
      runs: [
        {
          id: "r1",
          status: "completed",
          completed_at: new Date("2026-05-31T02:03:04Z"),
          started_at: null,
          file: { filename: "检测.docx" },
          user: { name: "Bob" },
        },
      ],
      cases: [
        {
          id: "c1",
          title: "案例 A",
          client_name: "客户 A",
          outcome: "draft",
          industry_tag: "餐饮",
        },
      ],
    });

    expect(results.map((result) => result.type)).toEqual(["user", "file", "run", "case"]);
    expect(results[0]).toMatchObject({
      id: "u1",
      title: "Alice",
      href: "/admin/users/u1",
      subtitle: "a@example.com · 管理员",
    });
    expect(results[1]).toMatchObject({ href: "/admin/runlogs?file=f1" });
    expect(results[2]).toMatchObject({ href: "/admin/runlogs/r1", title: "检测.docx" });
    expect(results[3]).toMatchObject({
      href: "/admin/cases/c1",
      subtitle: "客户 A · 餐饮 · 待复盘",
    });
  });
});
