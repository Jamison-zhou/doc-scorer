/**
 * P3 Task 16 — auth flow integration（真 DB）
 * ============================================
 *
 * 与 Phase A/B/C 的根本区别
 * -------------------------
 * 之前的单测全部 vi.mock 掉 db / NextAuth / bcrypt。本文件是 P3 第一份**真 DB**
 * 集成测试：
 * - 真 PrismaClient（lib/platform/db）→ 真 PostgreSQL（docker compose dev 容器）
 * - 真 bcryptjs.hash / compare（cost=10）
 * - 真 lib/platform/auth.ts → authorizeUser（含锁定查询、LoginAttempt 写入）
 *
 * 不直接走 HTTP /api/auth/callback/credentials —— 那是 Task 18 的 e2e 范畴。
 * authorizeUser 已经是 NextAuth Credentials Provider authorize() 内部直接调用
 * 的同一个函数（lib/platform/auth.ts 第 166 行），覆盖它即等价于覆盖业务逻辑，
 * 唯一未覆盖的只剩 NextAuth 自己的 csrf/cookie/session 编排——那一层 Task 18
 * 用真 dev server 验证。
 *
 * 数据隔离
 * --------
 * - email 全部以 `+test@example.com` 结尾，cleanup 严格按 contains 过滤，
 *   绝不 deleteMany() 全表，避免误删 P1/P2 dictionary 等数据（虽然现在 DB
 *   应该全空，但养成习惯）。
 * - 每个 it 之间清 LoginAttempt（避免锁定状态污染下一个用例）。
 * - beforeAll 建用户、afterAll 删，beforeEach 只清 LoginAttempt。
 *
 * 超时
 * ----
 * bcrypt cost=10 大约 ~80–150ms / 次。8 用例若都触发 hash 会偏慢，所以 hash
 * 只在 beforeAll 做一次复用；测试本身只调 compare（更快）。但锁定流程要
 * 5 次失败 + 1 次正确，意味着 6 次 compare ≈ 0.5–1s，留 10s testTimeout 足够。
 */
import { describe, it, beforeAll, afterAll, beforeEach, expect, vi } from "vitest";

// ----------------------------------------------------------------- //
// 必须在 import @/lib/platform/auth 之前 mock next-auth 一整个！
//
// 为何
// ----
// lib/platform/auth.ts 的 export `{ auth, handlers, signIn, signOut }` 在 import
// 时会执行 `NextAuth(config)`。Vitest 的 Node runner 跑到 next-auth/lib/env.js
// 的 `import "next/server"` 会爆 ERR_MODULE_NOT_FOUND（next-auth v5 beta 的
// ESM 子路径解析 bug，Phase A Task 4 已预警过 — edge/node 入口差异）。
//
// 我们要测的是 **authorizeUser / hashPassword** 这两个纯业务函数（真 DB +
// 真 bcrypt + 真 lockout），NextAuth 自己只是个 wrapper（它的 csrf/cookie/jwt
// 编排是 Task 18 用真 dev server 覆盖）。所以这里 stub 掉 next-auth 默认
// 导出与 Credentials / PrismaAdapter 即可。
// ----------------------------------------------------------------- //
vi.mock("next-auth", () => ({
  default: () => ({
    auth: vi.fn(),
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@auth/prisma-adapter", () => ({ PrismaAdapter: () => ({}) }));

import { db } from "@/lib/platform/db";
import { authorizeUser, hashPassword } from "@/lib/platform/auth";
import { LOCKOUT_WINDOW_MS } from "@/lib/platform/auth-lockout";

vi.setConfig({ testTimeout: 15_000 });

const TEST_EMAIL_PRESALES = "presales+test@example.com";
const TEST_EMAIL_ADMIN = "admin+test@example.com";
const TEST_EMAIL_INACTIVE = "inactive+test@example.com";
const TEST_PASSWORD = "test-password-123";
const describeDb = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

/** cleanup helper：只动测试相关 email（绝不全表删） */
async function cleanupTestRows(): Promise<void> {
  // LoginAttempt 没外键关联到 User（设计如此 — 即便用户被删，审计行也保留），
  // 所以删除顺序无所谓，但同一事务内更直观。
  await db.loginAttempt.deleteMany({
    where: { email: { contains: "+test@" } },
  });
  await db.user.deleteMany({
    where: { email: { contains: "+test@" } },
  });
}

describeDb("P3 Task 16 — auth flow integration (真 DB)", () => {
  let presalesUserId: string;
  let adminUserId: string;

  beforeAll(async () => {
    await cleanupTestRows();

    // bcrypt.hash 比较慢（~100ms），3 个用户共用一个 hash
    const hash = await hashPassword(TEST_PASSWORD);

    const presales = await db.user.create({
      data: {
        email: TEST_EMAIL_PRESALES,
        name: "Presales Test",
        password_hash: hash,
        role: "presales",
        is_active: true,
      },
    });
    presalesUserId = presales.id;

    const admin = await db.user.create({
      data: {
        email: TEST_EMAIL_ADMIN,
        name: "Admin Test",
        password_hash: hash,
        role: "admin",
        is_active: true,
      },
    });
    adminUserId = admin.id;

    await db.user.create({
      data: {
        email: TEST_EMAIL_INACTIVE,
        name: "Inactive Test",
        password_hash: hash,
        role: "presales",
        is_active: false, // ← 关键：模拟被禁用账号
      },
    });
  });

  afterAll(async () => {
    await cleanupTestRows();
    // Prisma 7 driver-adapter 模式下，进程退出时不主动 disconnect 会让 vitest
    // 挂着等连接超时（~10s）。手动断开。
    await db.$disconnect();
  });

  beforeEach(async () => {
    // 每个用例前清审计行 → 保证锁定窗口干净
    await db.loginAttempt.deleteMany({
      where: { email: { contains: "+test@" } },
    });
  });

  // ---------------------------------------------------------------- //
  // 1. 正确登录路径
  // ---------------------------------------------------------------- //
  it("正确凭证 → 返回 user 对象 + LoginAttempt success=true", async () => {
    const u = await authorizeUser(TEST_EMAIL_PRESALES, TEST_PASSWORD, "127.0.0.1");
    expect(u).not.toBeNull();
    expect(u!.id).toBe(presalesUserId);
    expect(u!.email).toBe(TEST_EMAIL_PRESALES);
    expect(u!.name).toBe("Presales Test");

    const attempts = await db.loginAttempt.findMany({
      where: { email: TEST_EMAIL_PRESALES },
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0].success).toBe(true);
    expect(attempts[0].ip).toBe("127.0.0.1");
  });

  // ---------------------------------------------------------------- //
  // 2. 角色注入：admin 登录返回 role=admin（验 jwt callback 上游数据源）
  // ---------------------------------------------------------------- //
  it("authorize 返回值带 role 字段（presales / admin）", async () => {
    const presales = await authorizeUser(TEST_EMAIL_PRESALES, TEST_PASSWORD, null);
    expect(presales?.role).toBe("presales");

    const admin = await authorizeUser(TEST_EMAIL_ADMIN, TEST_PASSWORD, null);
    expect(admin?.role).toBe("admin");
    expect(admin?.id).toBe(adminUserId);
  });

  // ---------------------------------------------------------------- //
  // 3. 错误密码
  // ---------------------------------------------------------------- //
  it("错误密码 → null + LoginAttempt success=false reason=bad_password", async () => {
    const u = await authorizeUser(TEST_EMAIL_PRESALES, "wrong-pw", null);
    expect(u).toBeNull();

    const attempts = await db.loginAttempt.findMany({
      where: { email: TEST_EMAIL_PRESALES },
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0].success).toBe(false);
    expect(attempts[0].failureReason).toBe("bad_password");
  });

  // ---------------------------------------------------------------- //
  // 4. 用户不存在
  // ---------------------------------------------------------------- //
  it("不存在用户 → null + reason=no_user（且不泄露 user 是否存在的差异）", async () => {
    const phantom = "ghost+test@example.com";
    const u = await authorizeUser(phantom, "anything", null);
    expect(u).toBeNull();

    const attempts = await db.loginAttempt.findMany({ where: { email: phantom } });
    expect(attempts).toHaveLength(1);
    expect(attempts[0].failureReason).toBe("no_user");
  });

  // ---------------------------------------------------------------- //
  // 5. is_active=false → 即便密码对也拒绝
  // ---------------------------------------------------------------- //
  it("inactive 用户 → null + reason=inactive（即便密码正确）", async () => {
    const u = await authorizeUser(TEST_EMAIL_INACTIVE, TEST_PASSWORD, null);
    expect(u).toBeNull();

    const attempts = await db.loginAttempt.findMany({
      where: { email: TEST_EMAIL_INACTIVE },
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0].failureReason).toBe("inactive");
  });

  // ---------------------------------------------------------------- //
  // 6. 5 次失败 → 第 6 次（即使密码正确）throw ACCOUNT_LOCKED
  // ---------------------------------------------------------------- //
  it("5 次失败触发锁定 → 第 6 次正确密码也 throw ACCOUNT_LOCKED:<ms>", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await authorizeUser(TEST_EMAIL_PRESALES, "wrong-pw", null);
      expect(r).toBeNull();
    }

    // 第 6 次：用对的密码也应该被拒
    await expect(
      authorizeUser(TEST_EMAIL_PRESALES, TEST_PASSWORD, null),
    ).rejects.toThrow(/^ACCOUNT_LOCKED:\d+$/);

    // 锁定路径也写一行（reason=locked），便于审计追溯
    const locked = await db.loginAttempt.findMany({
      where: { email: TEST_EMAIL_PRESALES, failureReason: "locked" },
    });
    expect(locked.length).toBeGreaterThanOrEqual(1);
  });

  // ---------------------------------------------------------------- //
  // 7. 窗口外的失败不计入
  // ---------------------------------------------------------------- //
  it("16 分钟前的失败不算入当前窗口（滑动窗口语义）", async () => {
    // 直接用 Prisma 写 5 行 attemptedAt 是 16 分钟前的失败行 →
    // 当前窗口内零失败 → 用对的密码应该正常登录通过。
    const longAgo = new Date(Date.now() - LOCKOUT_WINDOW_MS - 60_000);
    for (let i = 0; i < 5; i++) {
      await db.loginAttempt.create({
        data: {
          email: TEST_EMAIL_PRESALES,
          ip: null,
          success: false,
          failureReason: "bad_password",
          attemptedAt: longAgo,
        },
      });
    }

    const u = await authorizeUser(TEST_EMAIL_PRESALES, TEST_PASSWORD, null);
    expect(u).not.toBeNull();
    expect(u!.email).toBe(TEST_EMAIL_PRESALES);
  });

  // ---------------------------------------------------------------- //
  // 8. email 大小写不敏感
  // ---------------------------------------------------------------- //
  it("大写 email 输入 → 内部 normalize 仍能匹配 + 审计行存小写", async () => {
    const u = await authorizeUser(
      TEST_EMAIL_PRESALES.toUpperCase(),
      TEST_PASSWORD,
      null,
    );
    expect(u).not.toBeNull();
    expect(u!.email).toBe(TEST_EMAIL_PRESALES); // user.email 仍是建表时的小写

    const attempts = await db.loginAttempt.findMany({
      where: { email: TEST_EMAIL_PRESALES }, // 小写匹配能查到
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0].success).toBe(true);
  });
});
