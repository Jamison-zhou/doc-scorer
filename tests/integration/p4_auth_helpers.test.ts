/**
 * P4 Task 0 — requireAdmin / requireUser helper 测试
 * ========================================================
 *
 * 目标:覆盖 helper 的 4 条业务路径
 *   1. requireUser 已登录 → ok:true + session
 *   2. requireUser 未登录 → ok:false + 401
 *   3. requireAdmin 已登录但 role!=admin → ok:false + 403
 *   4. requireAdmin 已登录且 role==admin → ok:true + session
 *
 * Mock 策略
 * --------
 * - lib/platform/auth.ts 的 `auth` 是 `NextAuth(config)` 解构出来的;
 *   helper 内部闭包引用本地 `auth`,不是 import 的。
 * - 通过 `vi.mock("next-auth")` 把 NextAuth 工厂替换成返回 { auth: authMock }
 *   的函数,helper 调的就是 authMock。
 * - `vi.hoisted` 保证 authMock 在 hoisted 的 vi.mock 工厂里可见。
 * - 同时 stub credentials/prisma-adapter,防止 next-auth ESM 子路径解析爆 ERR_MODULE_NOT_FOUND
 *   (与 p3_auth.test.ts 同款防御)。
 */

import { describe, it, beforeEach, expect, vi } from "vitest";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));

vi.mock("next-auth", () => ({
  default: () => ({
    auth: authMock,
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@auth/prisma-adapter", () => ({ PrismaAdapter: () => ({}) }));

import { requireAdmin, requireUser } from "@/lib/platform/auth";

describe("requireUser", () => {
  beforeEach(() => authMock.mockReset());

  it("returns { ok:true, session } when logged in", async () => {
    authMock.mockResolvedValue({
      user: { id: "u1", email: "a@b.com", role: "presales" },
    });
    const r = await requireUser();
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.session.user.id).toBe("u1");
      expect(r.session.user.role).toBe("presales");
    }
  });

  it("returns 401 NextResponse when not logged in", async () => {
    authMock.mockResolvedValue(null);
    const r = await requireUser();
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(401);
    }
  });

  it("returns 401 NextResponse when session has no user", async () => {
    authMock.mockResolvedValue({ user: null });
    const r = await requireUser();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(401);
  });
});

describe("requireAdmin", () => {
  beforeEach(() => authMock.mockReset());

  it("returns { ok:true, session } when role == admin", async () => {
    authMock.mockResolvedValue({
      user: { id: "a1", email: "admin@x.com", role: "admin" },
    });
    const r = await requireAdmin();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.session.user.role).toBe("admin");
  });

  it("returns 403 when logged in but role != admin", async () => {
    authMock.mockResolvedValue({
      user: { id: "u2", email: "presales@x.com", role: "presales" },
    });
    const r = await requireAdmin();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(403);
  });

  it("returns 401 when not logged in", async () => {
    authMock.mockResolvedValue(null);
    const r = await requireAdmin();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(401);
  });
});
