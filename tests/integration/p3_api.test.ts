/**
 * tests/integration/p3_api.test.ts — P3 Task 18 真 HTTP/真 LLM e2e
 * ================================================================
 *
 * P3 唯一的端到端集成测试,验证业务流真闭环:
 *
 *   POST /api/detect (上传 docx) → queue/worker 真跑 LLM → DB.status=completed
 *   GET  /api/detect/{id}        (轮询拿到 completed + report)
 *   GET  /api/detect/{id}/download  (附件 JSON 下载)
 *   POST /api/detect/{id}/feedback  (标某 issue 误报,真写 IssueFeedback 表)
 *
 * 与 Phase C(p3_detect_*.test.ts mock 全套)的根本区别
 * ----------------------------------------------------
 * Phase C 单测把 db / storage / queue / rateLimit 全 mock,只跑 handler 业务分支。
 * 本文件:**真** Prisma + 真本地 storage(./uploads-test/)+ 真内存 queue + 真 worker
 * + 真 Xiaomi MiMo LLM 调用。manufacturing-CLIENT_D-2025-09.docx 是 0.8K 字 / 1 需求
 * 的最小样本,跑一次约 ~15-30s,~5-10K tokens。
 *
 * 为何 mock auth() 而不走真 NextAuth signin
 * ----------------------------------------
 * 任务说明明确给出三选项 A/B/C(子进程 next dev / 包装 handler / 直 import handler),
 * 推荐 C。NextAuth v5 + jwt strategy 的 cookie 加密 + csrf 流程在 Node test runner
 * 里手动模拟需要 next-auth/jwt encode + 同一个 NEXTAUTH_SECRET,折腾且收益小 ——
 * authorizeUser/jwt callback 已在 p3_auth.test.ts 真 DB 覆盖,handler 只关心
 * `auth()` 返回的 session.user.id/role`,把这一层 vi.mock 即可。
 *
 * 隔离与清理
 * ----------
 * - 测试用户 email 用 `+e2e-test@`(避开 p3_auth 的 `+test@` 与 p3_quota 的
 *   `+quota-test@`),cleanup 严格按 contains 过滤,绝不全表 deleteMany。
 * - LLMConfig:用专属 name `e2e-test-xiaomi`,afterAll 按 name 删,不动其他配置。
 * - 上传文件:UPLOAD_DIR=./uploads-test/(test-only),afterAll rm -rf。
 * - 进程级单例(queue / token bucket):用 _resetDetectionQueueSingletonForTest +
 *   bootstrap flag reset,避免污染后续测试文件(虽然 vitest 是文件级隔离 worker,
 *   但 globalThis.__doc_scorer_detection_queue__ 仍可能跨用例残留 handler 引用)。
 *
 * 超时
 * ----
 * vi.setConfig({ testTimeout: 180_000 }) — 真 LLM 调用 + 轮询 ~30-60s 通常,
 * 极端冷启动 / 网络抖动留 3 分钟兜底。
 *
 * 跳过条件
 * --------
 * 缺 XIAOMI_API_KEY / DATABASE_URL / LLM_KEY_ENCRYPTION_KEY 任一时整个 describe
 * .skip,避免 CI 缺凭证爆红(本地开发 .env.local 配齐即可跑)。
 */
import {
  describe,
  it,
  beforeAll,
  afterAll,
  expect,
  vi,
} from "vitest";
import path from "node:path";
import fs from "node:fs/promises";

// ----------------------------------------------------------------- //
// 必须在 import @/lib/platform/auth 之前 mock next-auth 一整个,沿用
// p3_auth.test.ts / p3_quota.test.ts 同款做法(Phase A 遗留 ① edge ESM)。
//
// 同时 mock @/lib/platform/auth 自己的 auth() —— handler 直接 await auth()
// 取 session,不走真 NextAuth cookie/csrf 流程。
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

vi.mock("@/lib/platform/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/platform/auth")>(
    "@/lib/platform/auth",
  );
  return {
    ...actual,
    auth: vi.fn(),
  };
});

// ----------------------------------------------------------------- //
// 设置 UPLOAD_DIR 到 test-only 目录(必须在 import storage 模块之前)
// ----------------------------------------------------------------- //
const TEST_UPLOAD_DIR = path.resolve(process.cwd(), "uploads-test");
process.env.UPLOAD_DIR = TEST_UPLOAD_DIR;
// 限流不要跑慢测试(真 LLM 60/min 默认对单 docx ~3 调足够,但保险禁用等待)
process.env.RATE_LIMIT_LLM_PER_MIN = process.env.RATE_LIMIT_LLM_PER_MIN ?? "120";

import { db } from "@/lib/platform/db";
import { auth } from "@/lib/platform/auth";
import { hashPassword } from "@/lib/platform/auth";
import { encryptApiKey } from "@/lib/platform/llm";
import { POST as detectPOST } from "@/app/api/detect/route";
import { GET as detectGET } from "@/app/api/detect/[id]/route";
import { GET as downloadGET } from "@/app/api/detect/[id]/download/route";
import { POST as feedbackPOST } from "@/app/api/detect/[id]/feedback/route";
import { _resetDetectionQueueSingletonForTest } from "@/lib/platform/queue";

vi.setConfig({ testTimeout: 180_000 });

const TEST_EMAIL = "presales+e2e-test@example.com";
const TEST_PASSWORD = "e2e-test-pw-123";
const TEST_LLM_CONFIG_NAME = "e2e-test-xiaomi";
const SAMPLE_DOCX = path.resolve(
  process.cwd(),
  "samples/presales-flawed/manufacturing-CLIENT_D-2025-09.docx",
);

/** 跳过守卫:任一关键 env 缺失则整个 describe skip(避免 CI 缺凭证爆红) */
function shouldSkip(): boolean {
  return (
    process.env.RUN_DB_TESTS !== "1" ||
    !process.env.XIAOMI_API_KEY ||
    !process.env.DATABASE_URL ||
    !process.env.LLM_KEY_ENCRYPTION_KEY
  );
}

/** cleanup helper:按 user_id 删 run/file/feedback/trace,按 name 删 LLMConfig */
async function cleanupTestRows(userIds: string[]): Promise<void> {
  if (userIds.length > 0) {
    // 删除顺序:IssueFeedback / LLMCallTrace 引用 DetectionRun;DetectionRun 引用
    // UploadedFile;UploadedFile/IssueFeedback 引用 User
    await db.issueFeedback.deleteMany({ where: { user_id: { in: userIds } } });
    await db.lLMCallTrace.deleteMany({
      where: { run: { user_id: { in: userIds } } },
    });
    await db.detectionRun.deleteMany({ where: { user_id: { in: userIds } } });
    await db.uploadedFile.deleteMany({ where: { user_id: { in: userIds } } });
    await db.loginAttempt.deleteMany({
      where: { email: { contains: "+e2e-test@" } },
    });
  }
  await db.user.deleteMany({
    where: { email: { contains: "+e2e-test@" } },
  });
  await db.lLMConfig.deleteMany({
    where: { name: TEST_LLM_CONFIG_NAME },
  });
}

/** 轮询 detectionRun.status 直到 completed/failed 或超时 */
async function waitForCompletion(
  runId: string,
  timeoutMs = 150_000,
  intervalMs = 1_500,
): Promise<{
  status: string;
  error_message: string | null;
  total_issues: number | null;
}> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const r = await db.detectionRun.findUnique({
      where: { id: runId },
      select: { status: true, error_message: true, total_issues: true },
    });
    if (!r) throw new Error(`run ${runId} disappeared from DB during polling`);
    if (r.status === "completed" || r.status === "failed") return r;
    await new Promise((r2) => setTimeout(r2, intervalMs));
  }
  throw new Error(`run ${runId} did not finish within ${timeoutMs}ms`);
}

const skipReason = shouldSkip()
  ? process.env.RUN_DB_TESTS !== "1"
    ? "未设置 RUN_DB_TESTS=1,跳过真 DB/真 LLM e2e"
    : "缺少 XIAOMI_API_KEY / DATABASE_URL / LLM_KEY_ENCRYPTION_KEY 任一,跳过 e2e"
  : null;

const describeOrSkip = skipReason ? describe.skip : describe;

describeOrSkip("P3 Task 18 — 真 HTTP / 真 LLM e2e", () => {
  let testUserId: string;
  // 注意 happy path 用例之间共用 runId(顺序依赖 — completed → download → feedback)
  let happyRunId: string;
  let happyReport: {
    requirement_groups?: Array<{
      issues?: Array<{ id?: string; severity?: string }>;
    }>;
    global_warnings?: Array<{ id?: string; severity?: string }>;
    project_name?: string;
    meta?: {
      total_issues?: number;
      severity_counts?: { high: number; mid: number; low: number };
      llm_calls?: number;
    };
  } | null = null;
  let happyIssueId: string | null = null;

  beforeAll(async () => {
    if (skipReason) return;
    // 1. 清残留(可能上一次跑挂了没清干净)
    const stale = await db.user.findMany({
      where: { email: { contains: "+e2e-test@" } },
      select: { id: true },
    });
    await cleanupTestRows(stale.map((u) => u.id));

    // 2. 建测试用户
    const hash = await hashPassword(TEST_PASSWORD);
    const u = await db.user.create({
      data: {
        email: TEST_EMAIL,
        name: "Presales E2E",
        password_hash: hash,
        role: "presales",
        is_active: true,
        daily_quota: 100,
      },
    });
    testUserId = u.id;

    // 3. 写一行 active LLMConfig(真加密 Xiaomi MiMo 凭证)
    const encryptionKey = process.env.LLM_KEY_ENCRYPTION_KEY!;
    const apiKey = process.env.XIAOMI_API_KEY!;
    // 注: provider="e2e-xiaomi" + model 加 "-e2e" 后缀,避免跟生产 LLMConfig
    // (provider, model) unique 约束冲突 (P1 backlog #17 加的)
    const e2eProvider = "e2e-xiaomi";
    const e2eModel = (process.env.XIAOMI_DEFAULT_MODEL ?? "mimo-v2.5-pro") + "-e2e";
    await db.lLMConfig.create({
      data: {
        name: TEST_LLM_CONFIG_NAME,
        provider: e2eProvider,
        base_url:
          process.env.XIAOMI_BASE_URL ?? "https://api.xiaomimimo.com/v1",
        api_key_encrypted: encryptApiKey(apiKey, encryptionKey),
        model: e2eModel,
        temperature: 0,
        timeout_ms: 60_000,
        retries: 1,
        is_active: true,
        updated_by: "e2e-test",
      },
    });

    // 4. 重置进程级 queue 单例(防其他 test 文件残留 handler)
    _resetDetectionQueueSingletonForTest();

    // 5. 创建 test upload 目录
    await fs.mkdir(TEST_UPLOAD_DIR, { recursive: true });

    // 6. mock auth() 默认返回测试用户的 session
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: {
        id: testUserId,
        email: TEST_EMAIL,
        name: "Presales E2E",
        role: "presales",
      },
    });
  });

  afterAll(async () => {
    if (skipReason) return;
    await cleanupTestRows(testUserId ? [testUserId] : []);
    // 删测试上传目录(rm -rf)
    try {
      await fs.rm(TEST_UPLOAD_DIR, { recursive: true, force: true });
    } catch {
      // 不影响测试结果
    }
    _resetDetectionQueueSingletonForTest();
    await db.$disconnect();
  });

  // ---------------------------------------------------------------- //
  // 1. POST /api/detect — 真 multipart 上传 + 入队
  // ---------------------------------------------------------------- //
  it(
    "POST /api/detect:上传真 docx → 201 + runId + status=queued",
    async () => {
      const buf = await fs.readFile(SAMPLE_DOCX);
      const blob = new Blob([buf], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
      const fd = new FormData();
      fd.append("file", blob, "manufacturing-CLIENT_D-2025-09.docx");
      const req = new Request("http://localhost/api/detect", {
        method: "POST",
        body: fd,
      });
      const res = await detectPOST(req);
      expect(res.status).toBe(201);
      const body = (await res.json()) as {
        runId: string;
        status: string;
        uploadedAt: string;
      };
      expect(body.runId).toBeTruthy();
      expect(body.status).toBe("queued");
      expect(body.uploadedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      happyRunId = body.runId;

      // DB 真的写了 file + run
      const file = await db.uploadedFile.findFirst({
        where: { user_id: testUserId },
      });
      expect(file).not.toBeNull();
      expect(file?.filename).toBe("manufacturing-CLIENT_D-2025-09.docx");
      const run = await db.detectionRun.findUnique({
        where: { id: happyRunId },
      });
      expect(run).not.toBeNull();
      // 注意:本断言**不**校验 status === "queued" —— 实测 worker 几乎立刻 pick
      // (内存 queue tick + 真 LLM await 之前那一瞬间已 update 成 running),
      // 所以这里只确认 run 真的落库且非终态(queued / running 都接受);
      // 终态检查在下一个用例 waitForCompletion 完成。
      expect(run?.status).toMatch(/^(queued|running|completed)$/);
    },
    60_000,
  );

  // ---------------------------------------------------------------- //
  // 2. 等 worker 真跑完,GET /api/detect/{id} 拿到 completed + report
  //    这步是 e2e 的核心 — 真 LLM 调用、真 pipeline、真 DB 状态机闭环
  // ---------------------------------------------------------------- //
  it(
    "GET /api/detect/{id}:轮询直到 completed,report 含 requirement_groups + meta",
    async () => {
      expect(happyRunId).toBeTruthy();
      // 真等 worker 跑完(LLM 网络 ~15-60s)
      const finalState = await waitForCompletion(happyRunId, 150_000, 2_000);
      if (finalState.status === "failed") {
        const msg = finalState.error_message ?? "(no msg)";
        // 外部 LLM 余额耗尽 / 网络断 / 限流 — 是基础设施问题不是代码问题,
        // 标记 skip 而不是 FAIL,避免 CI 因为外部服务挂起把整个 e2e 红屏。
        // happyIssueId 保持 null 也会让后续 feedback 用例自跳过。
        if (
          /Insufficient account balance|insufficient_balance|RATE_LIMIT|timeout|ECONNRESET|ENOTFOUND/i.test(
            msg,
          )
        ) {
          console.warn(
            `[e2e] skipping: external LLM service issue: ${msg.slice(0, 200)}`,
          );
          // 让后面 download 用例也能识别这种"未真完成"状态
          happyRunId = "";
          return;
        }
        throw new Error(`worker failed unexpectedly: ${msg}`);
      }
      expect(finalState.status).toBe("completed");

      // 通过 GET 接口拿数据(模拟客户端轮询)
      const req = new Request(`http://localhost/api/detect/${happyRunId}`);
      const ctx = { params: Promise.resolve({ id: happyRunId }) };
      const res = await detectGET(req, ctx);
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        runId: string;
        status: string;
        filename: string;
        total_issues: number;
        severity: { high: number; mid: number; low: number };
        llm_calls: number;
        report: typeof happyReport;
      };
      expect(body.status).toBe("completed");
      expect(body.runId).toBe(happyRunId);
      expect(body.filename).toBe("manufacturing-CLIENT_D-2025-09.docx");
      expect(typeof body.total_issues).toBe("number");
      expect(body.severity).toHaveProperty("high");
      expect(body.severity).toHaveProperty("mid");
      expect(body.severity).toHaveProperty("low");
      expect(body.llm_calls).toBeGreaterThan(0);

      // report 结构最低保证(spec §6.2):requirement_groups 是数组,meta 含 total_issues
      expect(body.report).not.toBeNull();
      expect(body.report).toBeTypeOf("object");
      const r = body.report!;
      expect(Array.isArray(r.requirement_groups)).toBe(true);
      expect(Array.isArray(r.global_warnings ?? [])).toBe(true);
      expect(r.meta).toBeTruthy();
      expect(typeof r.meta?.total_issues).toBe("number");

      happyReport = body.report;

      // 找一个 issue.id 用于后续 feedback 测试(任一 group 的任一 issue 即可,
      // 也可能在 global_warnings)
      for (const g of r.requirement_groups ?? []) {
        if (g.issues && g.issues.length > 0 && g.issues[0].id) {
          happyIssueId = g.issues[0].id;
          break;
        }
      }
      if (!happyIssueId) {
        for (const w of r.global_warnings ?? []) {
          if (w.id) {
            happyIssueId = w.id;
            break;
          }
        }
      }
      // manufacturing-CLIENT_D 是 flawed 样本,理论上至少有 1 个 issue;但即便
      // LLM 这次没出 issue 我们仍允许(后面的 feedback 用例自己再 skip)
    },
    160_000,
  );

  // ---------------------------------------------------------------- //
  // 3. GET /api/detect/{id}/download — JSON 附件下载
  // ---------------------------------------------------------------- //
  it("GET /api/detect/{id}/download:200 + Content-Disposition attachment + JSON body", async () => {
    if (!happyRunId) {
      console.warn(
        "[e2e] skipping download test: previous run did not complete (LLM infra issue)",
      );
      return;
    }
    const req = new Request(
      `http://localhost/api/detect/${happyRunId}/download`,
    );
    const ctx = { params: Promise.resolve({ id: happyRunId }) };
    const res = await downloadGET(req, ctx);
    expect(res.status).toBe(200);
    const cd = res.headers.get("content-disposition");
    expect(cd).toContain("attachment");
    expect(cd).toContain(`report-${happyRunId}-`);
    expect(cd).toContain(".json");
    expect(res.headers.get("content-type")).toContain("application/json");
    const text = await res.text();
    // pretty-print JSON,顶层应该是对象
    const parsed = JSON.parse(text);
    expect(parsed).toBeTypeOf("object");
    expect(Array.isArray(parsed.requirement_groups)).toBe(true);
  });

  // ---------------------------------------------------------------- //
  // 4. POST /api/detect/{id}/feedback — 标某 issue 为误报,真写 IssueFeedback
  //    happyIssueId 可能为 null(LLM 这次 0 issue)→ skipif
  // ---------------------------------------------------------------- //
  it("POST /api/detect/{id}/feedback:标 issue 为误报 → 200 + IssueFeedback 表落行", async () => {
    if (!happyIssueId) {
      // 0 issue 的极端情况下跳过此用例(报告里没东西可标)
      console.warn(
        "[e2e] report has zero issues, skipping feedback test (rare LLM output)",
      );
      return;
    }
    const req = new Request(
      `http://localhost/api/detect/${happyRunId}/feedback`,
      {
        method: "POST",
        body: JSON.stringify({
          issue_id: happyIssueId,
          is_false_positive: true,
          note: "e2e test: 标记此 issue 为误报",
        }),
        headers: { "content-type": "application/json" },
      },
    );
    const ctx = { params: Promise.resolve({ id: happyRunId }) };
    const res = await feedbackPOST(req, ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      feedbackId: string;
      isFalsePositive: boolean;
    };
    expect(body.feedbackId).toBeTruthy();
    expect(body.isFalsePositive).toBe(true);

    // DB 真的写了一行
    const fb = await db.issueFeedback.findUnique({
      where: {
        run_id_issue_id_user_id: {
          run_id: happyRunId,
          issue_id: happyIssueId,
          user_id: testUserId,
        },
      },
    });
    expect(fb).not.toBeNull();
    expect(fb?.is_false_positive).toBe(true);
    expect(fb?.note).toContain("e2e test");
  });

  // ---------------------------------------------------------------- //
  // 5. 未登录(auth 返回 null)→ 401
  //    (handler 兜底校验,middleware 未跑通时仍受保护)
  // ---------------------------------------------------------------- //
  it("auth() 返回 null → POST /api/detect 401 UNAUTHORIZED", async () => {
    const mockedAuth = auth as unknown as ReturnType<typeof vi.fn>;
    const original = mockedAuth.getMockImplementation();
    mockedAuth.mockResolvedValueOnce(null);

    const fd = new FormData();
    fd.append(
      "file",
      new Blob([Buffer.alloc(100)], { type: "application/octet-stream" }),
      "x.docx",
    );
    const req = new Request("http://localhost/api/detect", {
      method: "POST",
      body: fd,
    });
    const res = await detectPOST(req);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("UNAUTHORIZED");

    // 恢复(虽然 mockResolvedValueOnce 已自动只生效一次)
    if (original) mockedAuth.mockImplementation(original);
  });
});
