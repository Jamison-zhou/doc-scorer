/**
 * P4 W2 Wave 1 — /api/auth/register 真 DB 集成测试
 * =====================================================
 *
 * 直接调 route handler 的 POST,真 PrismaPg + 真 bcrypt + 真 EmployeeRoster
 * 表,验证 6 条业务路径:
 *   1. 成功(邮箱注册)→ 201 + userId,User + roster.user_id 都落库
 *   2. 成功(手机号注册)→ 同上,User.email=null
 *   3. ROSTER_NOT_FOUND   → 404,姓名不在该部门花名册
 *   4. ROSTER_AMBIGUOUS   → 409,同部门同名(Q1=B,故意不加 unique)
 *   5. ROSTER_ALREADY_REGISTERED → 409,roster.user_id 已绑
 *   6. ACCOUNT_TAKEN(邮箱)→ 409
 *   7. ACCOUNT_TAKEN(手机号)→ 409
 *   8. INVALID_INPUT(zod 失败)→ 400
 *
 * 隔离规则
 * --------
 * - 测试 dept 用 `__test_dept_*`(双下划线前缀),cleanup 严格过滤,绝不动 seed 的 7 个真部门
 * - 测试 user 用 `+register-test@example.com` / `188_test_phone_*`
 * - beforeEach 不清,但每个 it 用唯一 name + dept,避免相互污染
 */

import { describe, it, beforeAll, afterAll, expect, vi } from "vitest";

// 与 p3_auth.test.ts 同款 next-auth mock(防 ESM ERR_MODULE_NOT_FOUND)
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
import { POST } from "@/app/api/auth/register/route";

vi.setConfig({ testTimeout: 30_000 });

const TEST_DEPT_ALPHA = "__test_dept_alpha__";
const TEST_DEPT_BETA = "__test_dept_beta__";
const TEST_DEPT_AMBIG = "__test_dept_ambig__";
const TEST_DEPT_TAKEN = "__test_dept_taken__";
const describeDb = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

let _ipCounter = 0;

/** 构造一个 NextRequest-shaped Request 给 handler。
 *  每次调用生成唯一测试 IP,避免触发速率限制。 */
function buildReq(body: unknown): Request {
  const ip = `127.0.${Math.floor(_ipCounter / 256)}.${_ipCounter++ % 256}`;
  return new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

async function cleanupAll(): Promise<void> {
  // 先解绑可能导致外键阻塞的 user_id,再删 user / roster
  await db.employeeRoster.updateMany({
    where: { department: { startsWith: "__test_dept_" } },
    data: { user_id: null },
  });
  await db.user.deleteMany({
    where: {
      OR: [
        { email: { contains: "+register-test@" } },
        { phone: { startsWith: "188" } },
      ],
    },
  });
  await db.employeeRoster.deleteMany({
    where: { department: { startsWith: "__test_dept_" } },
  });
  await db.loginAttempt.deleteMany({
    where: { email: { contains: "register-test" } },
  });
}

describeDb("P4 W2 — POST /api/auth/register (真 DB)", () => {
  beforeAll(async () => {
    await cleanupAll();
    // 给每个用例一个干净的 roster 条目
    await db.employeeRoster.createMany({
      data: [
        { department: TEST_DEPT_ALPHA, name: "测试用户A", is_active: true },
        { department: TEST_DEPT_ALPHA, name: "测试用户B", is_active: true }, // 给 ACCOUNT_TAKEN 用
        { department: TEST_DEPT_BETA, name: "测试用户C", is_active: true },
        // 同 dept 同名 → ROSTER_AMBIGUOUS
        { department: TEST_DEPT_AMBIG, name: "重名小张", is_active: true },
        { department: TEST_DEPT_AMBIG, name: "重名小张", is_active: true },
        // 已绑用户 → ROSTER_ALREADY_REGISTERED
        { department: TEST_DEPT_TAKEN, name: "已注册用户", is_active: true },
      ],
    });
  });

  afterAll(async () => {
    await cleanupAll();
    await db.$disconnect();
  });

  it("1. 邮箱注册成功 → 201 + 落库 + roster 绑定", async () => {
    const res = await POST(
      buildReq({
        account: "userA+register-test@example.com",
        password: "secret123",
        department: TEST_DEPT_ALPHA,
        name: "测试用户A",
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.userId).toMatch(/^c[a-z0-9]{20,}$/); // cuid

    const user = await db.user.findUnique({ where: { id: body.userId } });
    expect(user).not.toBeNull();
    expect(user!.email).toBe("usera+register-test@example.com"); // lowercased
    expect(user!.phone).toBeNull();
    expect(user!.role).toBe("presales");
    expect(user!.is_active).toBe(true);

    const roster = await db.employeeRoster.findFirst({
      where: { department: TEST_DEPT_ALPHA, name: "测试用户A" },
    });
    expect(roster!.user_id).toBe(body.userId);
  });

  it("2. 手机号注册成功 → 201 + email=null + phone 落库", async () => {
    const res = await POST(
      buildReq({
        account: "18800000001",
        password: "secret123",
        department: TEST_DEPT_BETA,
        name: "测试用户C",
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    const user = await db.user.findUnique({ where: { id: body.userId } });
    expect(user!.email).toBeNull();
    expect(user!.phone).toBe("18800000001");
  });

  it("3. 姓名不在花名册 → 404 ROSTER_NOT_FOUND", async () => {
    const res = await POST(
      buildReq({
        account: "ghost+register-test@example.com",
        password: "secret123",
        department: TEST_DEPT_ALPHA,
        name: "查无此人",
      }),
    );
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("ROSTER_NOT_FOUND");
    expect(body.message).toContain("查无此人");
  });

  it("4. 同部门同名 → 409 ROSTER_AMBIGUOUS", async () => {
    const res = await POST(
      buildReq({
        account: "ambig+register-test@example.com",
        password: "secret123",
        department: TEST_DEPT_AMBIG,
        name: "重名小张",
      }),
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("ROSTER_AMBIGUOUS");
  });

  it("5. 该花名册条目已绑 → 409 ROSTER_ALREADY_REGISTERED", async () => {
    // 先注册一次让 roster 被绑
    const first = await POST(
      buildReq({
        account: "taken+register-test@example.com",
        password: "secret123",
        department: TEST_DEPT_TAKEN,
        name: "已注册用户",
      }),
    );
    expect(first.status).toBe(201);
    // 第二次同名注册
    const second = await POST(
      buildReq({
        account: "taken2+register-test@example.com",
        password: "secret123",
        department: TEST_DEPT_TAKEN,
        name: "已注册用户",
      }),
    );
    expect(second.status).toBe(409);
    const body = await second.json();
    expect(body.error).toBe("ROSTER_ALREADY_REGISTERED");
  });

  it("6. 邮箱已被注册 → 409 ACCOUNT_TAKEN", async () => {
    // 复用用例 1 的邮箱(已落库),用 dept_alpha 的另一个未绑 roster
    const res = await POST(
      buildReq({
        account: "userA+register-test@example.com", // 用例 1 已用
        password: "secret123",
        department: TEST_DEPT_ALPHA,
        name: "测试用户B",
      }),
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("ACCOUNT_TAKEN");
    expect(body.message).toContain("邮箱");
  });

  it("7. 手机号已被注册 → 409 ACCOUNT_TAKEN", async () => {
    // 复用用例 2 的手机号 18800000001
    // 用例 1 已绑 dept_alpha 测试用户A,改用一个未绑的 — 但 dept_alpha 都绑了
    // 直接新建一条 roster 给本用例用
    const fresh = await db.employeeRoster.create({
      data: { department: TEST_DEPT_ALPHA, name: "手机号冲突测试", is_active: true },
    });
    try {
      const res = await POST(
        buildReq({
          account: "18800000001", // 用例 2 已用
          password: "secret123",
          department: TEST_DEPT_ALPHA,
          name: "手机号冲突测试",
        }),
      );
      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body.error).toBe("ACCOUNT_TAKEN");
      expect(body.message).toContain("手机号");
    } finally {
      await db.employeeRoster.delete({ where: { id: fresh.id } }).catch(() => {});
    }
  });

  it("8. 账号格式非法(纯字符串)→ 400 INVALID_INPUT", async () => {
    const res = await POST(
      buildReq({
        account: "not-an-email-or-phone",
        password: "secret123",
        department: TEST_DEPT_ALPHA,
        name: "测试用户A",
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("INVALID_INPUT");
  });

  it("9. 密码过短 → 400 INVALID_INPUT", async () => {
    const res = await POST(
      buildReq({
        account: "short+register-test@example.com",
        password: "12345", // <6
        department: TEST_DEPT_ALPHA,
        name: "测试用户A",
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("INVALID_INPUT");
  });

  it("10. 请求体不是 JSON → 400 INVALID_INPUT", async () => {
    const ip = `127.0.${Math.floor(_ipCounter / 256)}.${_ipCounter++ % 256}`;
    const res = await POST(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
        body: "not-json{",
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("INVALID_INPUT");
  });
});
