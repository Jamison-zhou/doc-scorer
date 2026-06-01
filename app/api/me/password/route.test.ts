// @vitest-environment node
/**
 * app/api/me/password/route.test.ts
 *
 * 自服务改密端点集成测试 (真 DB + 真 bcrypt)
 *
 * 覆盖路径:
 *   - 未登录 → 401
 *   - 老密码错 → 401 BAD_OLD
 *   - 新密码不符强度 (< 8位 / 缺字母 / 缺数字) → 400
 *   - 成功 → password_must_change=false + password_hash 实际更换
 *
 * 引用: .review-log/20260507_audit_test_coverage.md 🔴 #4
 */

import { describe, it, beforeAll, afterAll, beforeEach, expect, vi } from "vitest";

// mock next-auth 整个包(含内部 auth()),让 requireUser 内部 auth() 可控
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

import bcrypt from "bcryptjs";
import { db } from "@/lib/platform/db";
import { POST } from "@/app/api/me/password/route";

vi.setConfig({ testTimeout: 30_000 });

const PREFIX = "__test_me_password_";
const TEST_EMAIL = `${PREFIX}user@example.com`;
const OLD_PASSWORD = "OldPass1"; // 符合强度: ≥8位 + 字母 + 数字
const describeDb = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

let testUserId = "";

function jsonReq(body: unknown): Request {
  return new Request("http://localhost/api/me/password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function cleanupAll(): Promise<void> {
  await db.user.deleteMany({
    where: { email: { startsWith: PREFIX } },
  });
}

describeDb("POST /api/me/password — 自服务改密 (真 DB)", () => {
  beforeAll(async () => {
    await cleanupAll();
    const hash = await bcrypt.hash(OLD_PASSWORD, 10);
    const u = await db.user.create({
      data: {
        email: TEST_EMAIL,
        name: "Test User",
        role: "presales",
        password_hash: hash,
        is_active: true,
        password_must_change: true, // 首次登录需改密场景
      },
      select: { id: true },
    });
    testUserId = u.id;
  });

  afterAll(async () => {
    await cleanupAll();
  });

  beforeEach(() => {
    authMock.mockReset();
  });

  // ------------------------------------------------------------------ //
  // 未登录
  // ------------------------------------------------------------------ //

  it("未登录 → 401 UNAUTHORIZED", async () => {
    authMock.mockResolvedValue(null);
    const r = await POST(jsonReq({ oldPassword: OLD_PASSWORD, newPassword: "NewPass1" }) as never);
    expect(r.status).toBe(401);
  });

  // ------------------------------------------------------------------ //
  // 旧密码错
  // ------------------------------------------------------------------ //

  it("旧密码错误 → 401 BAD_OLD", async () => {
    authMock.mockResolvedValue({
      user: { id: testUserId, email: TEST_EMAIL, role: "presales" },
      expires: "2099-01-01",
    });
    const r = await POST(jsonReq({ oldPassword: "WrongPassword1", newPassword: "NewPass1" }) as never);
    expect(r.status).toBe(401);
    const json = await r.json() as { error: string };
    expect(json.error).toBe("BAD_OLD");
  });

  // ------------------------------------------------------------------ //
  // 新密码强度不符
  // ------------------------------------------------------------------ //

  it("新密码少于 8 位 → 400 INVALID_INPUT", async () => {
    authMock.mockResolvedValue({
      user: { id: testUserId, email: TEST_EMAIL, role: "presales" },
      expires: "2099-01-01",
    });
    // 7 chars, has letter + digit but too short
    const r = await POST(jsonReq({ oldPassword: OLD_PASSWORD, newPassword: "Pass12" }) as never);
    expect(r.status).toBe(400);
    const json = await r.json() as { error: string };
    expect(json.error).toBe("INVALID_INPUT");
  });

  it("新密码缺字母 → 400 INVALID_INPUT", async () => {
    authMock.mockResolvedValue({
      user: { id: testUserId, email: TEST_EMAIL, role: "presales" },
      expires: "2099-01-01",
    });
    // all digits, no letter
    const r = await POST(jsonReq({ oldPassword: OLD_PASSWORD, newPassword: "12345678" }) as never);
    expect(r.status).toBe(400);
    const json = await r.json() as { error: string };
    expect(json.error).toBe("INVALID_INPUT");
  });

  it("新密码缺数字 → 400 INVALID_INPUT", async () => {
    authMock.mockResolvedValue({
      user: { id: testUserId, email: TEST_EMAIL, role: "presales" },
      expires: "2099-01-01",
    });
    // all letters, no digit
    const r = await POST(jsonReq({ oldPassword: OLD_PASSWORD, newPassword: "abcdefgh" }) as never);
    expect(r.status).toBe(400);
    const json = await r.json() as { error: string };
    expect(json.error).toBe("INVALID_INPUT");
  });

  // ------------------------------------------------------------------ //
  // 成功改密
  // ------------------------------------------------------------------ //

  it("成功 → ok=true + password_hash 更换 + password_must_change=false", async () => {
    authMock.mockResolvedValue({
      user: { id: testUserId, email: TEST_EMAIL, role: "presales" },
      expires: "2099-01-01",
    });
    const newPassword = "NewPass99";
    const r = await POST(jsonReq({ oldPassword: OLD_PASSWORD, newPassword }) as never);
    expect(r.status).toBe(200);
    const json = await r.json() as { ok: boolean };
    expect(json.ok).toBe(true);

    // 验证 DB 实际更新
    const fresh = await db.user.findUnique({ where: { id: testUserId } });
    // 新密码能比对上
    expect(await bcrypt.compare(newPassword, fresh!.password_hash)).toBe(true);
    // 旧密码不再有效
    expect(await bcrypt.compare(OLD_PASSWORD, fresh!.password_hash)).toBe(false);
    // password_must_change 已清除
    expect(fresh!.password_must_change).toBe(false);

    // 恢复旧密码供其他用例使用
    const oldHash = await bcrypt.hash(OLD_PASSWORD, 10);
    await db.user.update({
      where: { id: testUserId },
      data: { password_hash: oldHash, password_must_change: true },
    });
  });

  // ------------------------------------------------------------------ //
  // 新旧密码相同
  // ------------------------------------------------------------------ //

  it("新密码与旧密码相同 → 400 SAME", async () => {
    authMock.mockResolvedValue({
      user: { id: testUserId, email: TEST_EMAIL, role: "presales" },
      expires: "2099-01-01",
    });
    const r = await POST(jsonReq({ oldPassword: OLD_PASSWORD, newPassword: OLD_PASSWORD }) as never);
    expect(r.status).toBe(400);
    const json = await r.json() as { error: string };
    expect(json.error).toBe("SAME");
  });
});
