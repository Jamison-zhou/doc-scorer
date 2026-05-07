/**
 * lib/platform/permissions.test.ts
 *
 * 覆盖 985a251 修复后的 hasPermission / requirePermission /
 * getRolePermissions / requireAnyPermission。
 *
 * 引用: .review-log/20260507_audit_test_coverage.md 🔴 #1
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// mock auth() — 必须在 import 被测模块之前
const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));
vi.mock("./auth", () => ({ auth: authMock }));

// next/server 在 vitest node 环境下无法直接 import，mock 掉
vi.mock("next/server", () => {
  class NextResponse {
    status: number;
    _body: unknown;
    constructor(body: unknown, init?: { status?: number }) {
      this.status = init?.status ?? 200;
      this._body = body;
    }
    async json() {
      return this._body;
    }
    static json(body: unknown, init?: { status?: number }) {
      return new NextResponse(body, init);
    }
  }
  return { NextResponse };
});

import {
  hasPermission,
  requirePermission,
  requireAnyPermission,
  getRolePermissions,
  ALL_PERMISSIONS,
} from "./permissions";
import type { Session } from "next-auth";

// ---------------------------------------------------------------------------
// 辅助：构造 session
// ---------------------------------------------------------------------------
function makeSession(role: string, permissions?: string[]): Session {
  return {
    user: { id: "u1", name: "Test", email: "test@example.com", role, permissions },
    expires: "2099-01-01",
  } as unknown as Session;
}

// ---------------------------------------------------------------------------
// hasPermission
// ---------------------------------------------------------------------------
describe("hasPermission", () => {
  it("null session → false", () => {
    expect(hasPermission(null, "module:cases")).toBe(false);
  });

  it("session without user → false", () => {
    const s = { expires: "2099-01-01" } as unknown as Session;
    expect(hasPermission(s, "module:cases")).toBe(false);
  });

  it("user with no role → false (perms array checked)", () => {
    // no role, no permissions array
    const s = makeSession("" as never, undefined);
    // role="" is not "admin", perms undefined → false
    expect(hasPermission(s, "module:cases")).toBe(false);
  });

  it("admin role → true regardless of permissions array being empty", () => {
    const s = makeSession("admin", []);
    expect(hasPermission(s, "module:settings")).toBe(true);
  });

  it("admin role → true for module:cases", () => {
    const s = makeSession("admin", []);
    expect(hasPermission(s, "module:cases")).toBe(true);
  });

  it("presales role without matching perm → false", () => {
    const s = makeSession("presales", []);
    expect(hasPermission(s, "module:cases")).toBe(false);
  });

  it("pm role with matching perm → true", () => {
    const s = makeSession("pm", ["module:cases"]);
    expect(hasPermission(s, "module:cases")).toBe(true);
  });

  it("pm role without matching perm → false", () => {
    const s = makeSession("pm", ["module:cases"]); // does NOT have module:settings
    expect(hasPermission(s, "module:settings")).toBe(false);
  });

  it("pm role with permissions=undefined → false", () => {
    const s = makeSession("pm", undefined);
    expect(hasPermission(s, "module:cases")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// getRolePermissions
// ---------------------------------------------------------------------------
describe("getRolePermissions", () => {
  it("admin → returns Set containing ALL_PERMISSIONS", async () => {
    const perms = await getRolePermissions("admin");
    for (const p of ALL_PERMISSIONS) {
      expect(perms.has(p)).toBe(true);
    }
    // Explicitly confirm module:settings is present
    expect(perms.has("module:settings")).toBe(true);
  });

  it("pm → returns Set containing module:standards / module:cases / module:runlogs", async () => {
    const perms = await getRolePermissions("pm");
    expect(perms.has("module:standards")).toBe(true);
    expect(perms.has("module:cases")).toBe(true);
    expect(perms.has("module:runlogs")).toBe(true);
    // pm should NOT have settings
    expect(perms.has("module:settings")).toBe(false);
    expect(perms.has("module:users")).toBe(false);
  });

  it("presales → returns empty Set", async () => {
    const perms = await getRolePermissions("presales");
    expect(perms.size).toBe(0);
  });

  it("director → limited read perms, no admin-only perms", async () => {
    const perms = await getRolePermissions("director");
    expect(perms.has("module:overview")).toBe(true);
    expect(perms.has("module:cases")).toBe(true);
    expect(perms.has("module:settings")).toBe(false);
    expect(perms.has("module:users")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// requirePermission
// ---------------------------------------------------------------------------
describe("requirePermission", () => {
  beforeEach(() => {
    authMock.mockReset();
  });

  it("未登录 (auth returns null) → 401 UNAUTHORIZED", async () => {
    authMock.mockResolvedValue(null);
    const result = await requirePermission("module:cases");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
    }
  });

  it("session.user undefined → 401 UNAUTHORIZED", async () => {
    authMock.mockResolvedValue({ expires: "2099-01-01" });
    const result = await requirePermission("module:cases");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
    }
  });

  it("role=undefined → 403 FORBIDDEN (无角色信息)", async () => {
    authMock.mockResolvedValue({
      user: { id: "u1", email: "x@x.com" }, // no role
      expires: "2099-01-01",
    });
    const result = await requirePermission("module:cases");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(403);
    }
  });

  it("role=admin → ok=true (直通, no permission check)", async () => {
    authMock.mockResolvedValue({
      user: { id: "u1", email: "admin@x.com", role: "admin", permissions: [] },
      expires: "2099-01-01",
    });
    const result = await requirePermission("module:settings");
    expect(result.ok).toBe(true);
  });

  it("pm has permission → ok=true", async () => {
    authMock.mockResolvedValue({
      user: { id: "u2", email: "pm@x.com", role: "pm", permissions: ["module:cases"] },
      expires: "2099-01-01",
    });
    const result = await requirePermission("module:cases");
    expect(result.ok).toBe(true);
  });

  it("pm missing permission → 403 FORBIDDEN", async () => {
    authMock.mockResolvedValue({
      user: { id: "u2", email: "pm@x.com", role: "pm", permissions: ["module:cases"] },
      expires: "2099-01-01",
    });
    // pm has no module:settings
    const result = await requirePermission("module:settings");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(403);
    }
  });
});

// ---------------------------------------------------------------------------
// requireAnyPermission
// ---------------------------------------------------------------------------
describe("requireAnyPermission", () => {
  beforeEach(() => {
    authMock.mockReset();
  });

  it("未登录 → 401", async () => {
    authMock.mockResolvedValue(null);
    const result = await requireAnyPermission(["module:cases", "module:runlogs"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
    }
  });

  it("admin role → ok=true even with empty array passed", async () => {
    authMock.mockResolvedValue({
      user: { id: "u1", email: "admin@x.com", role: "admin" },
      expires: "2099-01-01",
    });
    const result = await requireAnyPermission(["module:settings"]);
    expect(result.ok).toBe(true);
  });

  it("pm hits at least 1 of the keys → ok=true", async () => {
    authMock.mockResolvedValue({
      user: { id: "u2", email: "pm@x.com", role: "pm" },
      expires: "2099-01-01",
    });
    // pm has module:cases
    const result = await requireAnyPermission(["module:settings", "module:cases"]);
    expect(result.ok).toBe(true);
  });

  it("pm hits none of the keys → 403", async () => {
    authMock.mockResolvedValue({
      user: { id: "u2", email: "pm@x.com", role: "pm" },
      expires: "2099-01-01",
    });
    // pm has no module:settings or module:users
    const result = await requireAnyPermission(["module:settings", "module:users"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(403);
    }
  });

  it("no role → 403", async () => {
    authMock.mockResolvedValue({
      user: { id: "u3", email: "x@x.com" },
      expires: "2099-01-01",
    });
    const result = await requireAnyPermission(["module:cases"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(403);
    }
  });
});
