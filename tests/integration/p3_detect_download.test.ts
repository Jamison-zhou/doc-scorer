/**
 * tests/integration/p3_detect_download.test.ts
 * ============================================
 *
 * P3 Task 14 集成测试 — GET /api/detect/{id}/download(JSON 附件下载)。
 *
 * 测试策略
 * --------
 * 同 p3_detect_get.test.ts:vi.mock auth + db,直接 import GET handler 调,
 * 用 Web Fetch API Request 构造请求(handler 不读 req.body,只用 ctx.params)。
 *
 * 覆盖矩阵
 * --------
 *   1. owner + completed → 200 + Content-Disposition 附件 + JSON body(pretty print)
 *   2. status=queued → 409 REPORT_NOT_READY + { status: "queued" }
 *   3. status=running → 409 REPORT_NOT_READY
 *   4. status=failed → 409 REPORT_NOT_READY
 *   5. 不存在的 runId → 404 NOT_FOUND
 *   6. 跨用户 → 403 FORBIDDEN
 *   7. admin 跨用户 → 200(权限放行)
 *   8. 未登录 → 401 UNAUTHORIZED + 不查 DB
 *   9. Cache-Control: no-store(全部响应)
 *  10. filename 头格式正确(report-{runId}-{YYYY-MM-DD}.json)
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

import { GET } from "@/app/api/detect/[id]/download/route";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

type MockFn = ReturnType<typeof vi.fn>;

// ---------- helper:构造 GET 请求 + ctx ----------
function callGET(id: string): Promise<Response> {
  const req = new Request(`http://localhost/api/detect/${id}/download`, {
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
    total_issues: 12,
    high_count: 2,
    mid_count: 5,
    low_count: 5,
    llm_calls: 4,
    total_tokens_input: 8000,
    total_tokens_output: 1200,
    detection_report:
      // 注意:用 in 判断而非 ?? — 让调用方能显式传 null 触发"completed 但 report 为 null"分支
      "detection_report" in opts
        ? opts.detection_report
        : ({
            issues: [{ id: "x1", title: "测试问题", severity: "high" }],
            meta: {
              total_issues: 12,
              severity_counts: { high: 2, mid: 5, low: 5 },
              llm_calls: 4,
            },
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

function loginAs(
  id: string,
  role: "presales" | "product" | "admin" = "presales",
): void {
  (auth as unknown as MockFn).mockResolvedValue({
    user: { id, email: `${id}@example.com`, name: id, role },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/detect/[id]/download", () => {
  it("owner + completed → 200 + Content-Disposition 附件 + pretty JSON body", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({ status: "completed" }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(200);

    // headers
    expect(res.headers.get("Content-Type")).toBe(
      "application/json; charset=utf-8",
    );
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const cd = res.headers.get("Content-Disposition");
    expect(cd).toBeTruthy();
    expect(cd).toContain("attachment");
    // filename 命名:report-{runId}-{YYYY-MM-DD}.json
    expect(cd).toMatch(/filename="report-run-abc123-\d{4}-\d{2}-\d{2}\.json"/);
    // 这里 completed_at = 2026-05-03,日期段必须是该日
    expect(cd).toContain("2026-05-03");

    // body(原始文本,带缩进)
    const text = await res.text();
    // 2-space pretty print → 必含换行 + "  "(两空格缩进)
    expect(text).toContain("\n");
    expect(text).toContain('  "issues"');

    const json = JSON.parse(text);
    expect(json).toMatchObject({
      issues: [{ id: "x1", title: "测试问题", severity: "high" }],
      meta: {
        total_issues: 12,
        severity_counts: { high: 2, mid: 5, low: 5 },
        llm_calls: 4,
      },
    });
  });

  it("status=queued → 409 REPORT_NOT_READY + 当前 status", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({
        status: "queued",
        started_at: null,
        completed_at: null,
        detection_report: null,
      }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(409);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error).toBe("REPORT_NOT_READY");
    expect(body.status).toBe("queued");
  });

  it("status=running → 409 REPORT_NOT_READY", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({
        status: "running",
        started_at: new Date("2026-05-03T10:00:00Z"),
        completed_at: null,
        detection_report: null,
      }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("REPORT_NOT_READY");
    expect(body.status).toBe("running");
  });

  it("status=failed → 409 REPORT_NOT_READY", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({
        status: "failed",
        completed_at: new Date("2026-05-03T10:00:15Z"),
        error_message: "parse error",
        detection_report: null,
      }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("REPORT_NOT_READY");
    expect(body.status).toBe("failed");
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

  it("跨用户(非 owner / 非 admin) → 403 FORBIDDEN", async () => {
    loginAs("user-2"); // 登录 user-2
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({ user_id: "user-1", status: "completed" }), // run 属于 user-1
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(403);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error).toBe("FORBIDDEN");
  });

  it("admin 跨用户 → 200(权限放行 + 拿到附件)", async () => {
    loginAs("admin-x", "admin");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({ user_id: "user-1", status: "completed" }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toContain("attachment");
    const json = JSON.parse(await res.text());
    expect(json.issues).toBeDefined();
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

  it("completed 但 detection_report=null(异常态) → 200 + 空对象 body", async () => {
    // 防御性测试:DB 一致性问题导致 status=completed 但 report 为 null,
    // handler 用 ?? {} 兜底,不应崩溃。
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({ status: "completed", detection_report: null }),
    );

    const res = await callGET("run-abc123");

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({});
  });
});
