import { describe, it, expect, beforeEach, vi } from "vitest";

// vi.mock 必须在 import 被测模块之前。这里 mock：
// - ./db：内存假 PrismaClient（user 表 + update 操作）
// - ./auth-lockout：可控的 getLockoutMs / recordAttempt 句柄
// - bcryptjs：默认让 compare/hash 走真实实现，但允许个别测试 spy
//
// 不 mock NextAuth 自己——auth.ts 顶层 export 的 { auth, handlers, signIn, signOut }
// 在 import 时会执行 NextAuth(config)；这一步不应触发任何 IO，所以 import 是安全的。

vi.mock("./db", () => {
  return {
    db: {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      // PrismaAdapter 在 import 时会读取若干 model 句柄，给空对象避免 ReferenceError
      account: {},
      session: {},
      verificationToken: {},
    },
  };
});

vi.mock("./auth-lockout", () => {
  return {
    getLockoutMs: vi.fn(),
    recordAttempt: vi.fn(),
    LOCKOUT_THRESHOLD: 5,
    LOCKOUT_WINDOW_MS: 15 * 60 * 1000,
  };
});

// next-auth 在 import 时会拉 next/server，vitest node 环境里找不到对应
// CJS/ESM 入口（"next/server" vs "next/server.js"）。这里把 next-auth /
// @auth/prisma-adapter / Credentials provider 整个 stub 掉——本测试只覆盖
// `authorizeUser` / `hashPassword` 两个纯函数，不需要真的初始化 NextAuth。
vi.mock("next-auth", () => {
  return {
    default: () => ({
      auth: vi.fn(),
      handlers: {},
      signIn: vi.fn(),
      signOut: vi.fn(),
    }),
  };
});

vi.mock("next-auth/providers/credentials", () => {
  return { default: (config: unknown) => config };
});

vi.mock("@auth/prisma-adapter", () => {
  return { PrismaAdapter: () => ({}) };
});

import bcrypt from "bcryptjs";
import { authorizeUser, hashPassword } from "./auth";
import { db } from "./db";
import { getLockoutMs, recordAttempt } from "./auth-lockout";

const mockFindUnique = db.user.findUnique as unknown as ReturnType<typeof vi.fn>;
const mockUpdate = db.user.update as unknown as ReturnType<typeof vi.fn>;
const mockGetLockoutMs = getLockoutMs as unknown as ReturnType<typeof vi.fn>;
const mockRecordAttempt = recordAttempt as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockFindUnique.mockReset();
  mockUpdate.mockReset();
  mockGetLockoutMs.mockReset();
  mockRecordAttempt.mockReset();
  // 默认未锁
  mockGetLockoutMs.mockResolvedValue(0);
  // update 默认返回个空对象即可
  mockUpdate.mockResolvedValue({});
});

/** 构造一个"标准"的 db.user 行；测试可以覆盖任意字段 */
async function makeUser(overrides: Partial<{
  id: string;
  email: string;
  name: string;
  role: "presales" | "product" | "admin";
  password_hash: string;
  is_active: boolean;
  plainPassword: string;
}> = {}) {
  const plain = overrides.plainPassword ?? "secret-pw";
  const hash = overrides.password_hash ?? (await bcrypt.hash(plain, 4));
  return {
    id: overrides.id ?? "u1",
    email: overrides.email ?? "user@example.com",
    name: overrides.name ?? "Tester",
    role: overrides.role ?? "presales",
    password_hash: hash,
    is_active: overrides.is_active ?? true,
    daily_quota: 100,
    created_at: new Date(),
    last_login_at: null,
    org_id: null,
    emailVerified: null,
  };
}

describe("auth.authorizeUser", () => {
  it("用户不存在 → 返回 null + 写 LoginAttempt(no_user)", async () => {
    mockFindUnique.mockResolvedValue(null);
    const u = await authorizeUser("nobody@example.com", "any-pw", "1.2.3.4");
    expect(u).toBeNull();
    expect(mockRecordAttempt).toHaveBeenCalledTimes(1);
    expect(mockRecordAttempt).toHaveBeenCalledWith({
      email: "nobody@example.com",
      ip: "1.2.3.4",
      success: false,
      failureReason: "no_user",
    });
    // 不应继续走 bcrypt 或 update
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("密码错 → 返回 null + 写 LoginAttempt(bad_password)", async () => {
    const user = await makeUser({ plainPassword: "right-pw" });
    mockFindUnique.mockResolvedValue(user);
    const u = await authorizeUser("user@example.com", "wrong-pw", "1.2.3.4");
    expect(u).toBeNull();
    expect(mockRecordAttempt).toHaveBeenCalledWith({
      email: "user@example.com",
      ip: "1.2.3.4",
      success: false,
      failureReason: "bad_password",
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("锁定中 → throw ACCOUNT_LOCKED + 不查 user", async () => {
    mockGetLockoutMs.mockResolvedValue(123_456);
    await expect(authorizeUser("user@example.com", "any", "1.2.3.4"))
      .rejects.toThrow(/ACCOUNT_LOCKED:123456/);
    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(mockRecordAttempt).toHaveBeenCalledWith({
      email: "user@example.com",
      ip: "1.2.3.4",
      success: false,
      failureReason: "locked",
    });
  });

  it("成功 → 返回 { id, email, name, role } + 写 success + 更新 last_login_at", async () => {
    const user = await makeUser({
      id: "u-123",
      email: "user@example.com",
      name: "Alice",
      role: "admin",
      plainPassword: "correct-pw",
    });
    mockFindUnique.mockResolvedValue(user);
    const u = await authorizeUser("user@example.com", "correct-pw", "1.2.3.4");
    expect(u).toEqual({
      id: "u-123",
      email: "user@example.com",
      name: "Alice",
      role: "admin",
    });
    expect(mockRecordAttempt).toHaveBeenCalledWith({
      email: "user@example.com",
      ip: "1.2.3.4",
      success: true,
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({
      where: { id: "u-123" },
      data: { last_login_at: expect.any(Date) },
    });
  });

  it("用户已停用 → 返回 null + 写 inactive", async () => {
    const user = await makeUser({ is_active: false, plainPassword: "right-pw" });
    mockFindUnique.mockResolvedValue(user);
    const u = await authorizeUser("user@example.com", "right-pw", "1.2.3.4");
    expect(u).toBeNull();
    expect(mockRecordAttempt).toHaveBeenCalledWith({
      email: "user@example.com",
      ip: "1.2.3.4",
      success: false,
      failureReason: "inactive",
    });
  });

  it("email 大小写不敏感：MixedCase 输入查 lowercase + 写 lowercase 审计", async () => {
    mockFindUnique.mockResolvedValue(null);
    await authorizeUser("USER@Example.COM", "pw", null);
    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { email: "user@example.com" },
    });
    expect(mockGetLockoutMs).toHaveBeenCalledWith("user@example.com");
    expect(mockRecordAttempt).toHaveBeenCalledWith({
      email: "user@example.com",
      ip: null,
      success: false,
      failureReason: "no_user",
    });
  });
});

describe("auth.hashPassword", () => {
  it("产出 bcrypt hash 且能被 compare 通过", async () => {
    const h = await hashPassword("abc");
    expect(h.startsWith("$2")).toBe(true);
    expect(await bcrypt.compare("abc", h)).toBe(true);
    expect(await bcrypt.compare("xyz", h)).toBe(false);
  });
});
