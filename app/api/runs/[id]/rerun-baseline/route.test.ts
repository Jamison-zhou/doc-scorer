/**
 * app/api/runs/[id]/rerun-baseline/route.test.ts
 *
 * POST /api/runs/[id]/rerun-baseline 路由层契约测试。
 *
 * 功能:
 *   用户触发"大变更重新全量评审"，创建 force_full_review=true 的新 run，
 *   复用同一个 file_id，入队走 baseline pipeline。
 *
 * 覆盖:
 *   - 未登录 → 401
 *   - source run 不存在 → 404
 *   - 非 owner 且非 admin → 403
 *   - admin 跨用户操作 → 成功
 *   - file 已被软删（findUnique 返回 null）→ 410
 *   - 正常路径: 创建 prev_run_id=source.id + force_full_review=true + 入队 + 返回 runId
 *   - 入队失败 → 500 ENQUEUE_FAILED, DB 已留新 run
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/platform/auth", () => ({
  auth: vi.fn(),
}));
vi.mock("@/lib/platform/db", () => ({
  db: {
    detectionRun: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    uploadedFile: {
      findUnique: vi.fn(),
    },
  },
}));
vi.mock("@/lib/platform/queueBootstrap", () => ({
  ensureQueue: vi.fn(),
}));
vi.mock("@/lib/platform/rateLimit", () => ({
  checkUserDailyQuota: vi.fn(),
}));

import { POST } from "@/app/api/runs/[id]/rerun-baseline/route";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { ensureQueue } from "@/lib/platform/queueBootstrap";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";

type Mock = ReturnType<typeof vi.fn>;
function asMock(fn: unknown): Mock {
  return fn as Mock;
}

function makeCtx(id = "source-run-1") {
  return { params: Promise.resolve({ id }) };
}

const SOURCE_RUN = {
  id: "source-run-1",
  user_id: "user-1",
  file_id: "file-abc",
};

const FAKE_FILE = { id: "file-abc" };

const NEW_RUN = { id: "new-run-999" };

function setupAuth(uid = "user-1", role: "presales" | "admin" = "presales") {
  asMock(auth).mockResolvedValue({
    user: { id: uid, email: "u@example.com", name: "U", role },
  });
}

function setupHappyDB(): void {
  asMock(db.detectionRun.findUnique).mockResolvedValue(SOURCE_RUN);
  asMock(db.uploadedFile.findUnique).mockResolvedValue(FAKE_FILE);
  asMock(db.detectionRun.create).mockResolvedValue(NEW_RUN);
  asMock(checkUserDailyQuota).mockResolvedValue({
    allowed: true,
    used: 1,
    limit: 100,
    resetAt: new Date("2026-05-07T00:00:00Z"),
  });
  const fakeQueue = { enqueue: vi.fn(async () => {}) };
  asMock(ensureQueue).mockReturnValue(fakeQueue);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/runs/[id]/rerun-baseline — 鉴权与前置校验", () => {
  it("未登录 → 401 UNAUTHORIZED", async () => {
    asMock(auth).mockResolvedValue(null);

    const req = new Request("http://localhost/api/runs/source-run-1/rerun-baseline", {
      method: "POST",
    });
    const res = await POST(req as never, makeCtx());

    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "UNAUTHORIZED" });
    expect(db.detectionRun.findUnique).not.toHaveBeenCalled();
  });

  it("source run 不存在 → 404 NOT_FOUND", async () => {
    setupAuth();
    asMock(db.detectionRun.findUnique).mockResolvedValue(null);

    const req = new Request("http://localhost/api/runs/source-run-1/rerun-baseline", {
      method: "POST",
    });
    const res = await POST(req as never, makeCtx());

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "NOT_FOUND" });
  });

  it("非 owner 且非 admin → 403 FORBIDDEN", async () => {
    setupAuth("intruder", "presales");
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      ...SOURCE_RUN,
      user_id: "real-owner",
    });

    const req = new Request("http://localhost/api/runs/source-run-1/rerun-baseline", {
      method: "POST",
    });
    const res = await POST(req as never, makeCtx());

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "FORBIDDEN" });
  });

  it("admin 跨用户操作 → 成功创建 run", async () => {
    setupAuth("admin-1", "admin");
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      ...SOURCE_RUN,
      user_id: "other-user",   // admin 跨用户
    });
    asMock(db.uploadedFile.findUnique).mockResolvedValue(FAKE_FILE);
    asMock(db.detectionRun.create).mockResolvedValue(NEW_RUN);
    asMock(checkUserDailyQuota).mockResolvedValue({
      allowed: true,
      used: 1,
      limit: 100,
      resetAt: new Date("2026-05-07T00:00:00Z"),
    });
    const fakeQueue = { enqueue: vi.fn(async () => {}) };
    asMock(ensureQueue).mockReturnValue(fakeQueue);

    const req = new Request("http://localhost/api/runs/source-run-1/rerun-baseline", {
      method: "POST",
    });
    const res = await POST(req as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ runId: NEW_RUN.id });
  });

  it("file 已被软删 → 410 FILE_GONE", async () => {
    setupAuth();
    asMock(db.detectionRun.findUnique).mockResolvedValue(SOURCE_RUN);
    // file findUnique 返回 null 模拟文件不存在
    asMock(db.uploadedFile.findUnique).mockResolvedValue(null);

    const req = new Request("http://localhost/api/runs/source-run-1/rerun-baseline", {
      method: "POST",
    });
    const res = await POST(req as never, makeCtx());

    expect(res.status).toBe(410);
    expect(await res.json()).toMatchObject({ error: "FILE_GONE" });
    // 不应创建新 run
    expect(db.detectionRun.create).not.toHaveBeenCalled();
  });
});

describe("POST /api/runs/[id]/rerun-baseline — 正常路径", () => {
  it("正常路径: 创建 prev_run_id=source.id + force_full_review=true 的新 run + 入队 + 返回 runId", async () => {
    setupAuth();
    setupHappyDB();

    const req = new Request("http://localhost/api/runs/source-run-1/rerun-baseline", {
      method: "POST",
    });
    const res = await POST(req as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ runId: NEW_RUN.id });

    // 检查 create 参数
    const createArg = asMock(db.detectionRun.create).mock.calls[0][0];
    expect(createArg.data.prev_run_id).toBe(SOURCE_RUN.id);
    expect(createArg.data.force_full_review).toBe(true);
    expect(createArg.data.status).toBe("queued");
    expect(createArg.data.file_id).toBe(SOURCE_RUN.file_id);
    expect(createArg.data.user_id).toBe(SOURCE_RUN.user_id);

    // 入队参数校验
    const fakeQueue = asMock(ensureQueue).mock.results[0].value as {
      enqueue: Mock;
    };
    expect(fakeQueue.enqueue).toHaveBeenCalledWith({
      runId: NEW_RUN.id,
      userId: SOURCE_RUN.user_id,
      fileId: SOURCE_RUN.file_id,
    });
  });

  it("入队失败 → 500 ENQUEUE_FAILED, DB 已留新 run", async () => {
    setupAuth();
    asMock(db.detectionRun.findUnique).mockResolvedValue(SOURCE_RUN);
    asMock(db.uploadedFile.findUnique).mockResolvedValue(FAKE_FILE);
    asMock(db.detectionRun.create).mockResolvedValue(NEW_RUN);
    asMock(checkUserDailyQuota).mockResolvedValue({
      allowed: true,
      used: 1,
      limit: 100,
      resetAt: new Date("2026-05-07T00:00:00Z"),
    });

    // 入队失败
    const fakeQueue = {
      enqueue: vi.fn(async () => {
        throw new Error("queue at capacity");
      }),
    };
    asMock(ensureQueue).mockReturnValue(fakeQueue);

    const req = new Request("http://localhost/api/runs/source-run-1/rerun-baseline", {
      method: "POST",
    });
    const res = await POST(req as never, makeCtx());

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toMatchObject({
      error: "ENQUEUE_FAILED",
      runId: NEW_RUN.id,
    });

    // DB 中新 run 已创建（不回滚）
    expect(db.detectionRun.create).toHaveBeenCalledOnce();
  });
});
