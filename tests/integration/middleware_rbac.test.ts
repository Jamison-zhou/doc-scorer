// @vitest-environment node
/**
 * tests/integration/middleware_rbac.test.ts
 *
 * 覆盖 middleware.ts 的 RBAC 路径映射规则
 * (含 985a251 新增的 /admin/settings → module:settings)
 *
 * 策略:
 *   - mock next-auth 让 auth() 返回可控 session
 *   - 直接调用 middleware(req) 函数，检查返回的 NextResponse
 *   - 不走 HTTP，无需 dev server
 *
 * 引用: .review-log/20260507_audit_test_coverage.md 🔴 #5
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// mock next-auth 必须在 import middleware 之前
// middleware.ts 调用 NextAuth(authConfig) → 返回 { auth }
// 我们让 auth() 返回 null 或指定 session
// ---------------------------------------------------------------------------
const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));

vi.mock("next-auth", () => ({
  default: () => ({
    auth: authMock,
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));

// auth.config imports next-auth types — only mocks are needed
vi.mock("@/lib/platform/auth.config", () => ({
  authConfig: {},
}));

import { middleware } from "@/middleware";

vi.setConfig({ testTimeout: 10_000 });

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/** Build a minimal NextRequest-like object */
function makeReq(pathname: string): Request & { nextUrl: URL & { clone: () => URL } } {
  const url = new URL(`http://localhost${pathname}`);
  const cloneUrl = (): URL & { clone: () => URL } => {
    const u = new URL(url.toString()) as URL & { clone: () => URL };
    u.clone = cloneUrl;
    return u;
  };
  const nextUrl = Object.assign(url, { clone: cloneUrl }) as URL & { clone: () => URL };

  const req = new Request(`http://localhost${pathname}`) as Request & {
    nextUrl: URL & { clone: () => URL };
  };
  Object.defineProperty(req, "nextUrl", { value: nextUrl, writable: false });
  return req;
}

/** Session for a given role, with optional explicit permissions array */
function makeSession(role: string, permissions?: string[]) {
  const perms = permissions ?? [];
  return {
    user: {
      id: "u1",
      email: "user@test.com",
      name: "Test",
      role,
      permissions: perms,
      password_must_change: false,
    },
    expires: "2099-01-01",
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("middleware RBAC — 路径映射", () => {
  beforeEach(() => {
    authMock.mockReset();
  });

  // -------- 公开路由 --------

  it("未登录访问 /login → 直接放行 (公开路由)", async () => {
    authMock.mockResolvedValue(null);
    const res = await middleware(makeReq("/login") as never);
    // Public paths return NextResponse.next() — no redirect
    expect(res.status).not.toBe(302);
  });

  // -------- 未登录 → redirect /login --------

  it("未登录访问 /admin/cases → redirect /login (3xx)", async () => {
    authMock.mockResolvedValue(null);
    const res = await middleware(makeReq("/admin/cases") as never);
    // NextResponse.redirect returns 307 by default
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/login");
  });

  it("未登录访问 /admin/settings → redirect /login (3xx)", async () => {
    authMock.mockResolvedValue(null);
    const res = await middleware(makeReq("/admin/settings") as never);
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/login");
  });

  // -------- pm 访问 --------

  it("pm 访问 /admin/cases → 通过 (pm 有 module:cases)", async () => {
    authMock.mockResolvedValue(makeSession("pm", ["module:cases"]));
    const res = await middleware(makeReq("/admin/cases") as never);
    // Should NOT be 403 or redirect
    expect(res.status).not.toBe(403);
    expect(res.status).not.toBe(302);
  });

  it("pm 访问 /admin/settings → 403 (pm 无 module:settings)", async () => {
    authMock.mockResolvedValue(makeSession("pm", ["module:cases", "module:runlogs"]));
    const res = await middleware(makeReq("/admin/settings") as never);
    expect(res.status).toBe(403);
  });

  it("pm 访问 /admin/users → 403 (pm 无 module:users)", async () => {
    authMock.mockResolvedValue(makeSession("pm", ["module:cases", "module:runlogs"]));
    const res = await middleware(makeReq("/admin/users") as never);
    expect(res.status).toBe(403);
  });

  // -------- presales 访问 --------

  it("presales 访问 /admin/cases → 403 (presales 无任何 module 权限)", async () => {
    authMock.mockResolvedValue(makeSession("presales", []));
    const res = await middleware(makeReq("/admin/cases") as never);
    expect(res.status).toBe(403);
  });

  // -------- admin 访问 --------

  it("admin 访问 /admin/settings → 通过 (admin role 兜底, permissions 数组可为空)", async () => {
    // Simulate legacy admin session with empty permissions array
    authMock.mockResolvedValue(makeSession("admin", []));
    const res = await middleware(makeReq("/admin/settings") as never);
    expect(res.status).not.toBe(403);
    expect(res.status).not.toBe(302);
  });

  it("admin 访问 /admin → 通过 (admin 兜底: 有所有 module 权限)", async () => {
    authMock.mockResolvedValue(makeSession("admin", []));
    const res = await middleware(makeReq("/admin") as never);
    expect(res.status).not.toBe(403);
    expect(res.status).not.toBe(302);
  });

  it("admin 访问 /admin/users → 通过", async () => {
    authMock.mockResolvedValue(makeSession("admin", []));
    const res = await middleware(makeReq("/admin/users") as never);
    expect(res.status).not.toBe(403);
    expect(res.status).not.toBe(302);
  });

  // -------- password_must_change 拦截 --------

  it("password_must_change=true 访问 /admin → redirect /change-password (3xx)", async () => {
    authMock.mockResolvedValue({
      ...makeSession("pm", ["module:cases"]),
      user: {
        ...makeSession("pm", ["module:cases"]).user,
        password_must_change: true,
      },
    });
    const res = await middleware(makeReq("/admin") as never);
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/change-password");
  });

  it("password_must_change=true 访问 /api/me/password → 放行", async () => {
    authMock.mockResolvedValue({
      ...makeSession("presales", []),
      user: {
        ...makeSession("presales", []).user,
        password_must_change: true,
      },
    });
    const res = await middleware(makeReq("/api/me/password") as never);
    // Should be allowed through (not redirect to /change-password)
    expect(res.status).not.toBe(302);
  });
});
