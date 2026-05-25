/**
 * tests/integration/p3_detect_post.test.ts
 * ========================================
 *
 * P3 Task 12 集成测试 — POST /api/detect。
 *
 * 测试策略
 * --------
 * 直接 import handler(POST function),用 vi.mock 替换全套 platform 依赖:
 *   - auth(NextAuth)
 *   - db(Prisma client)
 *   - storage(getStorage 工厂)
 *   - queueBootstrap(ensureQueue → 内存 fake)
 *   - rateLimit(checkUserDailyQuota)
 *   - notifier(notifyAdmin → spy)
 *
 * 用 Web Fetch API 的 Request + FormData 构造请求,无需起 HTTP server,
 * 完全在 vitest node 环境跑。
 *
 * Task 21 (p3_api.test.ts) 才用 supertest cookie jar 做真 HTTP 端到端,
 * 本 task 只验 handler 业务逻辑。
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------- mock 全套 platform 依赖 ----------
vi.mock("@/lib/platform/auth", () => ({
  auth: vi.fn(),
}));
vi.mock("@/lib/platform/db", () => ({
  db: {
    uploadedFile: { create: vi.fn() },
    detectionRun: {
      create: vi.fn(),
      findUnique: vi.fn(), // 用于 prev_run_id owner 校验
    },
    $transaction: vi.fn(),
  },
}));
vi.mock("@/lib/platform/storage", async () => {
  const actual = await vi.importActual<typeof import("@/lib/platform/storage")>(
    "@/lib/platform/storage",
  );
  return {
    ...actual,
    getStorage: vi.fn(),
  };
});
vi.mock("@/lib/platform/queueBootstrap", () => ({
  ensureQueue: vi.fn(),
}));
vi.mock("@/lib/platform/rateLimit", () => ({
  checkUserDailyQuota: vi.fn(),
  assertDailyQuotaInTx: vi.fn(),
}));
vi.mock("@/lib/platform/notifier", () => ({
  notifyAdmin: vi.fn(async () => {}),
}));

import { POST } from "@/app/api/detect/route";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { getStorage, FileTooLargeError } from "@/lib/platform/storage";
import { ensureQueue } from "@/lib/platform/queueBootstrap";
import { checkUserDailyQuota, assertDailyQuotaInTx } from "@/lib/platform/rateLimit";
import { notifyAdmin } from "@/lib/platform/notifier";

// ---------- helper:构造 multipart 请求 ----------
function makeReq(opts: {
  filename?: string;
  type?: string;
  body?: BodyInit | null;
  bytes?: number;
}): Request {
  const filename = opts.filename ?? "test.docx";
  const type =
    opts.type ??
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (opts.body !== undefined) {
    return new Request("http://localhost/api/detect", {
      method: "POST",
      body: opts.body,
    });
  }
  const bytes = opts.bytes ?? 1024;
  // PK\x03\x04 是 docx 真实头(zip),为方便不做实际验证,只是占位
  const buf = Buffer.alloc(bytes);
  buf.write("PK\x03\x04", 0);
  const blob = new Blob([buf], { type });
  const fd = new FormData();
  fd.append("file", blob, filename);
  return new Request("http://localhost/api/detect", {
    method: "POST",
    body: fd,
  });
}

// 默认 happy-path 配置:每个 test 之前重置成"全 OK 状态"
function setupHappy(): void {
  (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
    user: { id: "user-1", email: "u@example.com", name: "U", role: "user" },
  });
  (checkUserDailyQuota as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
    allowed: true,
    used: 3,
    limit: 100,
    resetAt: new Date("2026-05-04T00:00:00Z"),
  });

  const fakeStorage = {
    save: vi.fn(async (_uid: string, fid: string, name: string, _data: Buffer) => {
      const m = /\.(docx|pdf|txt)$/i.exec(name);
      const ext = m ? `.${m[1].toLowerCase()}` : "";
      return `${_uid}/${fid}${ext}`;
    }),
    read: vi.fn(),
    delete: vi.fn(),
    exists: vi.fn(),
    resolveAbsolute: vi.fn((p: string) => p),
  };
  (getStorage as unknown as ReturnType<typeof vi.fn>).mockReturnValue(fakeStorage);

  (db.uploadedFile.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    async ({ data }: { data: { id: string; user_id: string; filename: string } }) => ({
      ...data,
      uploaded_at: new Date("2026-05-03T10:00:00Z"),
      deleted_at: null,
      size: 1024,
      mime_type:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      storage_path: `${data.user_id}/${data.id}.docx`,
    }),
  );
  (db.detectionRun.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    async ({ data }: { data: { user_id: string; file_id: string; status: string } }) => ({
      id: "run-abc123",
      ...data,
      started_at: null,
      completed_at: null,
    }),
  );

  // 默认 findUnique 返回 null: prev_run_id 校验路径静默丢弃
  (db.detectionRun.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);

  (assertDailyQuotaInTx as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
  (db.$transaction as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    async (cb: (tx: {
      uploadedFile: { create: typeof db.uploadedFile.create };
      detectionRun: { create: typeof db.detectionRun.create; count: ReturnType<typeof vi.fn> };
      $executeRaw: ReturnType<typeof vi.fn>;
      user: { findUnique: ReturnType<typeof vi.fn> };
    }) => Promise<unknown>) => {
      const tx = {
        uploadedFile: { create: db.uploadedFile.create },
        detectionRun: {
          create: db.detectionRun.create,
          count: vi.fn().mockResolvedValue(0),
        },
        $executeRaw: vi.fn(),
        user: { findUnique: vi.fn().mockResolvedValue({ daily_quota: 100 }) },
      };
      return cb(tx);
    },
  );

  const fakeQueue = { enqueue: vi.fn(async () => {}) };
  (ensureQueue as unknown as ReturnType<typeof vi.fn>).mockReturnValue(fakeQueue);
}

beforeEach(() => {
  vi.clearAllMocks();
  setupHappy();
});

describe("POST /api/detect", () => {
  it("happy path: 201 + runId + 全套 side effect", async () => {
    const req = makeReq({});
    const res = await POST(req);

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      runId: "run-abc123",
      status: "queued",
    });
    expect(typeof body.uploadedAt).toBe("string");

    // storage.save 被调用
    const storage = (getStorage as unknown as ReturnType<typeof vi.fn>).mock.results[0]
      .value as { save: ReturnType<typeof vi.fn> };
    expect(storage.save).toHaveBeenCalledOnce();
    const [uid, fid, name] = storage.save.mock.calls[0];
    expect(uid).toBe("user-1");
    expect(fid).toMatch(/^[a-f0-9]{32}$/);
    expect(name).toBe("test.docx");

    // DB 两条 create 都被调
    expect(db.uploadedFile.create).toHaveBeenCalledOnce();
    expect(db.detectionRun.create).toHaveBeenCalledOnce();
    const runArg = (db.detectionRun.create as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0][0];
    expect(runArg.data.status).toBe("queued");
    expect(runArg.data.user_id).toBe("user-1");

    // 入队
    const queue = (ensureQueue as unknown as ReturnType<typeof vi.fn>).mock.results[0]
      .value as { enqueue: ReturnType<typeof vi.fn> };
    expect(queue.enqueue).toHaveBeenCalledWith({
      runId: "run-abc123",
      userId: "user-1",
      fileId: fid,
    });

    // 配额被查
    expect(checkUserDailyQuota).toHaveBeenCalledWith("user-1");
  });

  it("未登录 → 401 UNAUTHORIZED", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const req = makeReq({});
    const res = await POST(req);

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("UNAUTHORIZED");

    // 不应该走配额 / DB / queue
    expect(checkUserDailyQuota).not.toHaveBeenCalled();
    expect(db.uploadedFile.create).not.toHaveBeenCalled();
  });

  it("配额超限 → 429 QUOTA_EXCEEDED + used/limit/resetAt", async () => {
    (checkUserDailyQuota as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      allowed: false,
      used: 100,
      limit: 100,
      resetAt: new Date("2026-05-04T00:00:00Z"),
    });

    const req = makeReq({});
    const res = await POST(req);

    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body).toEqual({
      error: "QUOTA_EXCEEDED",
      message: "今日检测次数已达上限",
      used: 100,
      limit: 100,
      resetAt: "2026-05-04T00:00:00.000Z",
    });

    // 不应继续往下
    expect(db.uploadedFile.create).not.toHaveBeenCalled();
  });

  it("文件类型错误 → 400 INVALID_FILE_TYPE", async () => {
    const req = makeReq({
      filename: "evil.exe",
      type: "application/octet-stream",
    });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("INVALID_FILE_TYPE");
    expect(body.receivedName).toBe("evil.exe");

    expect(db.uploadedFile.create).not.toHaveBeenCalled();
  });

  it("文件超大 → 413 FILE_TOO_LARGE + maxBytes", async () => {
    // 临时把限制压到 100 字节,文件给 200 字节(File.size 字段会真实反映)
    const old = process.env.MAX_UPLOAD_BYTES;
    process.env.MAX_UPLOAD_BYTES = "100";
    try {
      const req = makeReq({ bytes: 200 });
      const res = await POST(req);

      expect(res.status).toBe(413);
      const body = await res.json();
      expect(body.error).toBe("FILE_TOO_LARGE");
      expect(body.maxBytes).toBe(100);
      expect(body.size).toBe(200);

      expect(db.uploadedFile.create).not.toHaveBeenCalled();
    } finally {
      if (old === undefined) delete process.env.MAX_UPLOAD_BYTES;
      else process.env.MAX_UPLOAD_BYTES = old;
    }
  });

  it("multipart 缺 file 字段 → 400 MISSING_FILE", async () => {
    const fd = new FormData();
    fd.append("note", "no file here");
    const req = new Request("http://localhost/api/detect", {
      method: "POST",
      body: fd,
    });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("MISSING_FILE");
  });

  it("storage.save 失败 → 500 + 不创 DetectionRun + 不入队 + 通知 admin", async () => {
    const fakeStorage = {
      save: vi.fn(async () => {
        throw new Error("disk full");
      }),
      read: vi.fn(),
      delete: vi.fn(),
      exists: vi.fn(),
      resolveAbsolute: vi.fn(),
    };
    (getStorage as unknown as ReturnType<typeof vi.fn>).mockReturnValue(fakeStorage);

    const req = makeReq({});
    const res = await POST(req);

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("INTERNAL_ERROR");

    expect(db.uploadedFile.create).not.toHaveBeenCalled();
    expect(db.detectionRun.create).not.toHaveBeenCalled();

    const queueResults = (ensureQueue as unknown as ReturnType<typeof vi.fn>).mock
      .results;
    if (queueResults.length > 0) {
      const q = queueResults[0].value as { enqueue: ReturnType<typeof vi.fn> };
      expect(q.enqueue).not.toHaveBeenCalled();
    }

    expect(notifyAdmin).toHaveBeenCalled();
  });

  it("storage 抛 FileTooLargeError → 413(防御:size pre-check 漏掉的情况)", async () => {
    const fakeStorage = {
      save: vi.fn(async () => {
        throw new FileTooLargeError(2048, 1024);
      }),
      read: vi.fn(),
      delete: vi.fn(),
      exists: vi.fn(),
      resolveAbsolute: vi.fn(),
    };
    (getStorage as unknown as ReturnType<typeof vi.fn>).mockReturnValue(fakeStorage);

    const req = makeReq({});
    const res = await POST(req);

    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error).toBe("FILE_TOO_LARGE");
    expect(body.size).toBe(2048);
    expect(body.maxBytes).toBe(1024);
  });

  it("DB.uploadedFile.create 失败 → 500 + 不入队 + 通知 admin", async () => {
    (db.uploadedFile.create as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("unique constraint"),
    );

    const req = makeReq({});
    const res = await POST(req);

    expect(res.status).toBe(500);
    expect(db.detectionRun.create).not.toHaveBeenCalled();

    const queueResults = (ensureQueue as unknown as ReturnType<typeof vi.fn>).mock
      .results;
    if (queueResults.length > 0) {
      const q = queueResults[0].value as { enqueue: ReturnType<typeof vi.fn> };
      expect(q.enqueue).not.toHaveBeenCalled();
    }
    expect(notifyAdmin).toHaveBeenCalled();
  });

  it("queue.enqueue 失败 → 500 INTERNAL_ERROR + 通知 admin (DB 已落 status=queued,不回滚)", async () => {
    const fakeQueue = {
      enqueue: vi.fn(async () => {
        throw new Error("queue at capacity");
      }),
    };
    (ensureQueue as unknown as ReturnType<typeof vi.fn>).mockReturnValue(fakeQueue);

    const req = makeReq({});
    const res = await POST(req);

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("INTERNAL_ERROR");
    expect(body.runId).toBe("run-abc123"); // 透传给客户端便于查询

    // DB 两条记录已经写入(故意不回滚:bootstrap 重启会扫回来)
    expect(db.uploadedFile.create).toHaveBeenCalled();
    expect(db.detectionRun.create).toHaveBeenCalled();
    expect(notifyAdmin).toHaveBeenCalled();
  });

  it("docx 文件 mime 留空但扩展名 .docx → 接受(浏览器有时不发 mime)", async () => {
    const req = makeReq({ type: "" });
    const res = await POST(req);

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.runId).toBe("run-abc123");
  });

  it("form 含 force_full_review=true → detectionRun.create 被调时 data.force_full_review=true", async () => {
    const fd = new FormData();
    const buf = Buffer.alloc(1024);
    buf.write("PK\x03\x04", 0);
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    fd.append("file", blob, "test.docx");
    fd.append("force_full_review", "true");
    const req = new Request("http://localhost/api/detect", { method: "POST", body: fd });

    const res = await POST(req);
    expect(res.status).toBe(201);

    const runArg = (db.detectionRun.create as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(runArg.data.force_full_review).toBe(true);
  });

  it("form 含 valid prev_run_id → detectionRun.create data.prev_run_id 被设置", async () => {
    // 让 findUnique 返回属于当前用户的已完成 run
    (db.detectionRun.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      id: "prev-run-456",
      user_id: "user-1",
      status: "completed",
    });

    const fd = new FormData();
    const buf = Buffer.alloc(1024);
    buf.write("PK\x03\x04", 0);
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    fd.append("file", blob, "test.docx");
    fd.append("prev_run_id", "prev-run-456");
    const req = new Request("http://localhost/api/detect", { method: "POST", body: fd });

    const res = await POST(req);
    expect(res.status).toBe(201);

    const runArg = (db.detectionRun.create as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(runArg.data.prev_run_id).toBe("prev-run-456");
  });

  it("prev_run_id 属于他人 → 静默丢弃,detectionRun.create 不带 prev_run_id", async () => {
    // findUnique 返回属于另一个用户的 run
    (db.detectionRun.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      id: "other-run-789",
      user_id: "other-user",   // 不是 "user-1"
      status: "completed",
    });

    const fd = new FormData();
    const buf = Buffer.alloc(1024);
    buf.write("PK\x03\x04", 0);
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    fd.append("file", blob, "test.docx");
    fd.append("prev_run_id", "other-run-789");
    const req = new Request("http://localhost/api/detect", { method: "POST", body: fd });

    const res = await POST(req);
    expect(res.status).toBe(201);

    // prev_run_id 应被静默丢弃，create 中不含该字段
    const runArg = (db.detectionRun.create as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(runArg.data).not.toHaveProperty("prev_run_id");
  });
});
