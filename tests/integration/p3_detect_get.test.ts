/**
 * tests/integration/p3_detect_get.test.ts
 * =======================================
 *
 * P3 Task 13 集成测试 — GET /api/detect/{id}。
 *
 * 测试策略
 * --------
 * 同 p3_detect_post.test.ts:vi.mock auth + db,直接 import GET handler 调,
 * 用 Web Fetch API Request 构造请求(handler 不读 req.body,只用 ctx.params)。
 *
 * 覆盖矩阵
 * --------
 *   1. owner 查 completed run → 200 + report + severity + 全套 meta
 *   2. owner 查 queued run → 200 + 不含 report / started_at
 *   3. owner 查 running run → 200 + started_at + 不含 report
 *   4. owner 查 failed run → 200 + error_message
 *   5. 跨用户查别人的 run → 403 FORBIDDEN
 *   6. admin 查任何 run → 200(权限放行)
 *   7. 不存在的 runId → 404 NOT_FOUND
 *   8. 未登录 → 401 UNAUTHORIZED
 *   9. Cache-Control: no-store 头检查(全部响应)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------- mock platform ----------
vi.mock("@/lib/platform/auth", () => ({
  auth: vi.fn(),
}));
vi.mock("@/lib/platform/db", () => ({
  db: {
    detectionRun: { findUnique: vi.fn() },
  },
}));

import { GET } from "@/app/api/detect/[id]/route";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

type MockFn = ReturnType<typeof vi.fn>;

// ---------- helper:构造 GET 请求 + ctx ----------
function callGET(id: string): Promise<Response> {
  const req = new Request(`http://localhost/api/detect/${id}`, {
    method: "GET",
  });
  const ctx = { params: Promise.resolve({ id }) };
  return GET(req, ctx);
}

// ---------- helper:伪造 DetectionRun 行 ----------
interface FakeRunOpts {
  id?: string;
  user_id?: string;
  status?: "queued" | "running" | "completed" | "failed";
  filename?: string;
  started_at?: Date | null;
  completed_at?: Date | null;
  total_issues?: number | null;
  high_count?: number | null;
  mid_count?: number | null;
  low_count?: number | null;
  llm_calls?: number | null;
  total_tokens_input?: number | null;
  total_tokens_output?: number | null;
  detection_report?: unknown;
  error_message?: string | null;
}
function fakeRun(opts: FakeRunOpts = {}): Record<string, unknown> {
  const filename = opts.filename ?? "test.docx";
  return {
    id: opts.id ?? "run-abc123",
    user_id: opts.user_id ?? "user-1",
    file_id: "file-1",
    status: opts.status ?? "completed",
    started_at: opts.started_at ?? new Date("2026-05-03T10:00:00Z"),
    completed_at: opts.completed_at ?? new Date("2026-05-03T10:00:30Z"),
    total_issues: opts.total_issues ?? 12,
    high_count: opts.high_count ?? 2,
    mid_count: opts.mid_count ?? 5,
    low_count: opts.low_count ?? 5,
    llm_calls: opts.llm_calls ?? 4,
    total_tokens_input: opts.total_tokens_input ?? 8000,
    total_tokens_output: opts.total_tokens_output ?? 1200,
    detection_report:
      opts.detection_report ??
      ({
        issues: [{ id: "x1", title: "测试问题" }],
        meta: { total_issues: 12, severity_counts: { high: 2, mid: 5, low: 5 }, llm_calls: 4 },
      } as unknown),
    error_message: opts.error_message ?? null,
    file: {
      id: "file-1",
      filename,
      size: 1024,
      mime_type:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      storage_path: "user-1/file-1.docx",
      uploaded_at: new Date("2026-05-03T09:59:00Z"),
      deleted_at: null,
      user_id: opts.user_id ?? "user-1",
    },
  };
}

function loginAs(id: string, role: "presales" | "product" | "admin" = "presales"): void {
  (auth as unknown as MockFn).mockResolvedValue({
    user: { id, email: `${id}@example.com`, name: id, role },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/detect/[id]", () => {
  it("owner 查 completed run → 200 + 完整 report + severity 聚合", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({ status: "completed" }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    const body = await res.json();
    expect(body).toMatchObject({
      runId: "run-abc123",
      status: "completed",
      filename: "test.docx",
      total_issues: 12,
      severity: { high: 2, mid: 5, low: 5 },
      llm_calls: 4,
      total_tokens_input: 8000,
      total_tokens_output: 1200,
    });
    // started_at / completed_at 都存在
    expect(typeof body.started_at).toBe("string");
    expect(typeof body.completed_at).toBe("string");
    // report 完整内联
    expect(body.report).toMatchObject({
      issues: [{ id: "x1", title: "测试问题" }],
      meta: { total_issues: 12, llm_calls: 4 },
    });
  });

  it("owner 查 queued run → 200 + 不含 report / started_at", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({
        status: "queued",
        started_at: null,
        completed_at: null,
        detection_report: null,
        total_issues: null,
        high_count: null,
        mid_count: null,
        low_count: null,
        llm_calls: null,
      }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(200);
    const body = await res.json();
    // #8 后 queued/running 响应加 stage 字段(可能为 null)
    expect(body).toMatchObject({
      runId: "run-abc123",
      status: "queued",
      filename: "test.docx",
    });
    // 不应该带 report / started_at / severity
    expect(body.report).toBeUndefined();
    expect(body.started_at).toBeUndefined();
    expect(body.severity).toBeUndefined();
  });

  it("owner 查 running run → 200 + started_at + 不含 report", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({
        status: "running",
        started_at: new Date("2026-05-03T10:00:00Z"),
        completed_at: null,
        detection_report: null,
        total_issues: null,
      }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      runId: "run-abc123",
      status: "running",
      filename: "test.docx",
      started_at: "2026-05-03T10:00:00.000Z",
    });
    expect(body.report).toBeUndefined();
    expect(body.completed_at).toBeUndefined();
  });

  it("owner 查 failed run → 200 + error_message + completed_at", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({
        status: "failed",
        completed_at: new Date("2026-05-03T10:00:15Z"),
        error_message: "parse: Unsupported format",
        detection_report: null,
      }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      runId: "run-abc123",
      status: "failed",
      filename: "test.docx",
      completed_at: "2026-05-03T10:00:15.000Z",
      error_message: "parse: Unsupported format",
    });
    expect(body.report).toBeUndefined();
    expect(body.severity).toBeUndefined();
  });

  it("其他用户查不属于自己的 run → 403 FORBIDDEN", async () => {
    loginAs("user-2"); // 登录 user-2
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({ user_id: "user-1" }), // run 属于 user-1
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(403);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error).toBe("FORBIDDEN");
  });

  it("admin 查任何 run → 200(权限放行)", async () => {
    loginAs("admin-x", "admin"); // 登录 admin
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({ user_id: "user-1", status: "completed" }), // run 属于 user-1
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.runId).toBe("run-abc123");
    expect(body.status).toBe("completed");
    expect(body.report).toBeDefined();
  });

  it("不存在的 runId → 404 NOT_FOUND", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(null);

    const res = await callGET("run-nonexistent");

    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error).toBe("NOT_FOUND");
  });

  it("未登录 → 401 UNAUTHORIZED + 不查 DB", async () => {
    (auth as unknown as MockFn).mockResolvedValue(null);

    const res = await callGET("run-abc123");

    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error).toBe("UNAUTHORIZED");

    expect(db.detectionRun.findUnique).not.toHaveBeenCalled();
  });
});
