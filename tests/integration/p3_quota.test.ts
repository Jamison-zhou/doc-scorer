/**
 * P3 Task 17 — daily quota 真 DB 集成测试
 * ========================================
 *
 * 与 lib/platform/rateLimit.test.ts 的区别
 * ---------------------------------------
 * 单测全部 vi.mock("./db") 走内存假表,只验证逻辑分支。本文件是 P3 Phase D 第二份
 * 真 DB 集成测试(继 p3_auth.test.ts 之后):
 * - 真 PrismaClient (lib/platform/db) → 真 PostgreSQL(docker compose dev 容器)
 * - 真 detectionRun.count() 走 Prisma 关联过滤(file.uploaded_at >= todayUtcStart)
 * - 真 User.daily_quota 字段读写(default 100 / override 验证)
 *
 * 不直接走 POST /api/detect —— 那是 Task 18 e2e 范畴。
 * checkUserDailyQuota 是 API route 入队前直接调用的同一个函数(app/api/detect/route.ts),
 * 覆盖它即等价于覆盖 quota 业务逻辑;HTTP 层 csrf/cookie/multipart 编排留 Task 18。
 *
 * 数据隔离
 * --------
 * - email 全部以 `+test@example.com` 结尾,cleanup 严格按 contains 过滤,
 *   绝不 deleteMany() 全表(沿用 p3_auth.test.ts 同款约束)。
 * - 每个 it 之间清 detectionRun + uploadedFile(按 user_id 范围),保证用例隔离。
 * - beforeAll 建用户、afterAll 删,beforeEach 清当前用户的 run/file。
 *
 * 数据准备
 * --------
 * 每个用例自己 seed —— 不在 beforeEach 统一 seed N 行,因为不同用例需要 0/50/100/
 * 跨日不同形态。批量用 Prisma createMany,100 行约 ~150-300ms;100 个 detectionRun
 * 也 createMany(都引用同一个 seed file id 即可,quota 计数只看关联 file.uploaded_at,
 * 不要求一对一)—— 这与生产路径(每次 detect 都建 file+run)不同,但对 quota count
 * 函数等价,且大幅减少建表压力。
 *
 * 超时
 * ----
 * createMany 100 行 + count + cleanup,单用例 ~500ms;预留 testTimeout=15s。
 */
import { describe, it, beforeAll, afterAll, beforeEach, expect, vi } from "vitest";

// ----------------------------------------------------------------- //
// 必须在 import 任何 lib/platform/auth 链之前 mock next-auth 一整个,
// 同 p3_auth.test.ts 第 50-59 行(Phase A Task 4 遗留 ① edge ESM 问题)。
//
// 本文件本身不直接 import auth.ts,但 lib/platform/db.ts 反向被 auth 链引用,
// vitest tree-shaking 仍可能拉到 next-auth 模块图。保险起见同款 stub。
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
import { checkUserDailyQuota, _internals } from "@/lib/platform/rateLimit";

vi.setConfig({ testTimeout: 15_000 });

// 注意 email pattern:必须用窄 pattern `+quota-test@`(而不是和 p3_auth 共用
// `+test@`),否则 vitest 文件级并行时两个集成测试文件会互删对方的 user,触发
// FK 外键约束(UploadedFile_user_id_fkey)爆出 PrismaClientKnownRequestError。
// 实测:单独跑 p3_quota / p3_auth 都 PASS,合并跑后者 afterAll cleanup 失败。
const TEST_EMAIL_DEFAULT = "quota-default+quota-test@example.com";
const TEST_EMAIL_OVERRIDE = "quota-override+quota-test@example.com";
const TEST_EMAIL_INACTIVE = "quota-inactive+quota-test@example.com";
const describeDb = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

/** cleanup helper:按 user_id 删 run/file,按 email contains 删 user(不全表删) */
async function cleanupTestRows(userIds: string[]): Promise<void> {
  if (userIds.length > 0) {
    // 删除顺序:DetectionRun → UploadedFile → User(外键依赖)
    await db.detectionRun.deleteMany({ where: { user_id: { in: userIds } } });
    await db.uploadedFile.deleteMany({ where: { user_id: { in: userIds } } });
  }
  // 窄 pattern:只删 quota 测试自己的 user,避免误删 p3_auth 的 `+test@` user
  await db.user.deleteMany({
    where: { email: { contains: "+quota-test@" } },
  });
}

/**
 * 批量 seed N 个 today 的 DetectionRun(关联同一个新建 file)。
 *
 * 注意:checkUserDailyQuota 的 count where 是 `file.uploaded_at >= todayUtcStart`,
 * 通过 Prisma 关联过滤——只要关联的 file 是今日上传的,所有 run 都会被计入。所以
 * 不必给每个 run 单独建 file(那样 100 行要建 200 行更慢且无业务差异)。
 *
 * uploadedAt 显式传一个固定 today 值(不依赖 default now()),便于跨日用例直接
 * 改成昨天。
 */
async function seedRuns(
  userId: string,
  n: number,
  uploadedAt: Date,
): Promise<string> {
  // 1) 单个 file 引用所有 run
  const file = await db.uploadedFile.create({
    data: {
      user_id: userId,
      filename: `seed-${userId}.docx`,
      size: 1024,
      mime_type:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      storage_path: `test/${userId}/seed.docx`,
      uploaded_at: uploadedAt,
    },
  });
  if (n === 0) return file.id;

  // 2) 批量建 N 个 run(createMany 比循环 create 快一个数量级)
  await db.detectionRun.createMany({
    data: Array.from({ length: n }, () => ({
      user_id: userId,
      file_id: file.id,
      status: "completed" as const,
    })),
  });
  return file.id;
}

describeDb("P3 Task 17 — daily quota integration (真 DB)", () => {
  let defaultUserId: string;
  let overrideUserId: string;
  let inactiveUserId: string;

  beforeAll(async () => {
    // 先清残留(可能上一次跑挂了没清干净)。这里需要先查 id 才能删 run/file,
    // 但残留 user 的 id 不知道——退而求其次:cleanup 在 user 删除前把 contains
    // 匹配出的 id 一并捞出来。
    const stale = await db.user.findMany({
      where: { email: { contains: "+quota-test@" } },
      select: { id: true },
    });
    await cleanupTestRows(stale.map((u) => u.id));

    const defaultUser = await db.user.create({
      data: {
        email: TEST_EMAIL_DEFAULT,
        name: "Quota Default",
        password_hash: "x", // 本测试不走登录路径,任意值即可
        role: "presales",
        is_active: true,
        // daily_quota 不显式传 → schema default = 100
      },
    });
    defaultUserId = defaultUser.id;

    const overrideUser = await db.user.create({
      data: {
        email: TEST_EMAIL_OVERRIDE,
        name: "Quota Override",
        password_hash: "x",
        role: "presales",
        is_active: true,
        daily_quota: 200, // ← override default 100
      },
    });
    overrideUserId = overrideUser.id;

    const inactiveUser = await db.user.create({
      data: {
        email: TEST_EMAIL_INACTIVE,
        name: "Quota Inactive",
        password_hash: "x",
        role: "presales",
        is_active: false, // ← 关键:验证 quota 检查不看 is_active
        daily_quota: 100,
      },
    });
    inactiveUserId = inactiveUser.id;
  });

  afterAll(async () => {
    await cleanupTestRows([defaultUserId, overrideUserId, inactiveUserId]);
    // 同 p3_auth:Prisma 7 driver-adapter 模式下,进程退出时不主动 disconnect
    // 会让 vitest 挂着等连接超时。手动断开。
    await db.$disconnect();
  });

  beforeEach(async () => {
    // 每个用例前清当前测试用户的 run/file —— 保证 quota 计数干净起点。
    // 不动 LoginAttempt(本文件不写)、不动其他 email 的 user。
    await db.detectionRun.deleteMany({
      where: { user_id: { in: [defaultUserId, overrideUserId, inactiveUserId] } },
    });
    await db.uploadedFile.deleteMany({
      where: { user_id: { in: [defaultUserId, overrideUserId, inactiveUserId] } },
    });
  });

  // ---------------------------------------------------------------- //
  // 1. 新用户(零 detection)→ allowed=true, used=0, limit=100
  // ---------------------------------------------------------------- //
  it("新用户无 DetectionRun → allowed=true, used=0, limit=100", async () => {
    const r = await checkUserDailyQuota(defaultUserId);
    expect(r.allowed).toBe(true);
    expect(r.used).toBe(0);
    expect(r.limit).toBe(100); // schema default
  });

  // ---------------------------------------------------------------- //
  // 2. 今日已 50 → allowed=true, used=50, limit=100
  // ---------------------------------------------------------------- //
  it("今日已跑 50 次 → allowed=true, used=50, limit=100", async () => {
    await seedRuns(defaultUserId, 50, new Date());
    const r = await checkUserDailyQuota(defaultUserId);
    expect(r.allowed).toBe(true);
    expect(r.used).toBe(50);
    expect(r.limit).toBe(100);
  });

  // ---------------------------------------------------------------- //
  // 3. 今日满额 100 → allowed=false
  // ---------------------------------------------------------------- //
  it("今日已跑 100 次 → allowed=false, used=100, limit=100", async () => {
    await seedRuns(defaultUserId, 100, new Date());
    const r = await checkUserDailyQuota(defaultUserId);
    expect(r.allowed).toBe(false);
    expect(r.used).toBe(100);
    expect(r.limit).toBe(100);
  });

  // ---------------------------------------------------------------- //
  // 4. 跨日:昨日 100 次,今日 0 次 → allowed=true, used=0
  //    (验证 file.uploaded_at >= todayUtcStart 过滤生效)
  // ---------------------------------------------------------------- //
  it("跨日:昨日 100 次今日 0 次 → allowed=true, used=0", async () => {
    // 昨天 UTC 18:00(确保已跨过今日 UTC 0:00,不会被算进今日)
    const yesterday = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await seedRuns(defaultUserId, 100, yesterday);
    const r = await checkUserDailyQuota(defaultUserId);
    expect(r.allowed).toBe(true);
    expect(r.used).toBe(0);
    expect(r.limit).toBe(100);
  });

  // ---------------------------------------------------------------- //
  // 5. User.daily_quota=200 override
  //    今日 100 次:default 用户会满,override 用户仍未满
  // ---------------------------------------------------------------- //
  it("User.daily_quota=200 override → 今日 100 仍 allowed", async () => {
    await seedRuns(overrideUserId, 100, new Date());
    const r = await checkUserDailyQuota(overrideUserId);
    expect(r.allowed).toBe(true);
    expect(r.used).toBe(100);
    expect(r.limit).toBe(200); // ← 不是 default 100
  });

  it("User.daily_quota=200 override → 今日 200 才 allowed=false", async () => {
    await seedRuns(overrideUserId, 200, new Date());
    const r = await checkUserDailyQuota(overrideUserId);
    expect(r.allowed).toBe(false);
    expect(r.used).toBe(200);
    expect(r.limit).toBe(200);
  });

  // ---------------------------------------------------------------- //
  // 6. resetAt 精确到明日 Asia/Shanghai 0:00 (UTC 表现为 16:00)
  // ---------------------------------------------------------------- //
  it("resetAt 必须是明日 Asia/Shanghai 0:00", async () => {
    const before = new Date();
    const r = await checkUserDailyQuota(defaultUserId);
    expect(r.resetAt.getUTCMinutes()).toBe(0);
    expect(r.resetAt.getUTCSeconds()).toBe(0);
    expect(r.resetAt.getUTCMilliseconds()).toBe(0);
    // 在未来 24 小时内
    expect(r.resetAt.getTime()).toBeGreaterThan(before.getTime());
    expect(r.resetAt.getTime()).toBeLessThanOrEqual(
      before.getTime() + 24 * 60 * 60 * 1000 + 1000,
    );
    // 与 _internals.tomorrowShStart() 一致(同源)
    const expected = _internals.tomorrowShStart();
    expect(r.resetAt.getTime()).toBe(expected.getTime());
  });

  // ---------------------------------------------------------------- //
  // 7. inactive user:quota 检查不看 is_active(职责分离)
  //    middleware/authorizeUser 已经拦掉登录,inactive user 不会调到这里;
  //    但若调到了,quota 函数本身只算 detection 数,不应该多加业务判断。
  //    设计意图见 lib/platform/rateLimit.ts 第 192 行注释。
  // ---------------------------------------------------------------- //
  it("inactive user:仍按 quota 规则返回(不被 is_active 阻塞)", async () => {
    await seedRuns(inactiveUserId, 30, new Date());
    const r = await checkUserDailyQuota(inactiveUserId);
    expect(r.allowed).toBe(true); // 30 < 100,即便 inactive 也 allowed
    expect(r.used).toBe(30);
    expect(r.limit).toBe(100);
  });

  // ---------------------------------------------------------------- //
  // 8. user 不存在 → allowed=false, limit=0(防御性短路,plan §rateLimit.ts 实现)
  // ---------------------------------------------------------------- //
  it("user 不存在 → allowed=false, limit=0", async () => {
    const r = await checkUserDailyQuota("ghost-user-id-not-in-db");
    expect(r.allowed).toBe(false);
    expect(r.limit).toBe(0);
    expect(r.used).toBe(0);
  });

  // ---------------------------------------------------------------- //
  // 9. 边界:今日 99 次 → allowed=true(< limit),今日 100 次 → allowed=false(== limit)
  //    检查 used < limit 而非 used <= limit
  // ---------------------------------------------------------------- //
  it("边界:99 次 allowed,100 次不 allowed(used < limit 严格小于)", async () => {
    await seedRuns(defaultUserId, 99, new Date());
    let r = await checkUserDailyQuota(defaultUserId);
    expect(r.allowed).toBe(true);
    expect(r.used).toBe(99);

    // 再加 1 个 run(不重建 file,直接 create 一行 run 关联到现有 file)
    const existing = await db.uploadedFile.findFirst({
      where: { user_id: defaultUserId },
      select: { id: true },
    });
    expect(existing).not.toBeNull();
    await db.detectionRun.create({
      data: { user_id: defaultUserId, file_id: existing!.id, status: "completed" },
    });

    r = await checkUserDailyQuota(defaultUserId);
    expect(r.allowed).toBe(false);
    expect(r.used).toBe(100);
  });
});
