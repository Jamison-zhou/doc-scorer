/**
 * tests/integration/p3_feedback_post.test.ts
 * ==========================================
 *
 * P3 Task 15 集成测试 — POST /api/detect/{id}/feedback。
 *
 * 测试策略
 * --------
 * 同 p3_detect_get.test.ts:vi.mock auth + db,直接 import POST handler 调,
 * 用 Web Fetch API Request + JSON body 构造请求。
 *
 * 覆盖矩阵
 * --------
 *   1. owner 标 issue 为误报 → 200 + IssueFeedback row + isFalsePositive=true
 *   2. 重复点同一 issue → upsert(update,不创新行)
 *   3. 撤销:isFalsePositive=false → upsert(update)
 *   4. issue_id 不存在于报告 → 400 INVALID_ISSUE_ID
 *   5. run status != completed(queued)→ 409 REPORT_NOT_READY
 *   6. run status = failed → 409 REPORT_NOT_READY
 *   7. 跨用户 → 403 FORBIDDEN
 *   8. admin 跨用户 → 200(权限放行)
 *   9. 不存在 runId → 404 NOT_FOUND
 *  10. 未登录 → 401 UNAUTHORIZED + 不查 DB
 *  11. body 缺 issue_id → 400 INVALID_BODY + zod 错误
 *  12. body 不是 JSON → 400 INVALID_BODY
 *  13. issue_id 命中 global_warnings → 200(覆盖另一分支)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------- mock platform ----------
vi.mock("@/lib/platform/auth", () => ({
  auth: vi.fn(),
}));
vi.mock("@/lib/platform/db", () => ({
  db: {
    detectionRun: { findUnique: vi.fn() },
    issueFeedback: { upsert: vi.fn() },
  },
}));

import { POST } from "@/app/api/detect/[id]/feedback/route";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

type MockFn = ReturnType<typeof vi.fn>;

// ---------- helper:构造 POST 请求 ----------
function callPOST(id: string, body: unknown, opts: { rawBody?: string } = {}): Promise<Response> {
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  };
  if (opts.rawBody !== undefined) {
    init.body = opts.rawBody;
  } else {
    init.body = JSON.stringify(body);
  }
  const req = new Request(`http://localhost/api/detect/${id}/feedback`, init);
  const ctx = { params: Promise.resolve({ id }) };
  return POST(req, ctx);
}

// ---------- helper:伪造 DetectionRun 行(默认有 2 个 requirement_groups + 1 个 global_warning) ----------
interface FakeRunOpts {
  id?: string;
  user_id?: string;
  status?: "queued" | "running" | "completed" | "failed";
  filename?: string;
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
    started_at: new Date("2026-05-03T10:00:00Z"),
    completed_at: new Date("2026-05-03T10:00:30Z"),
    total_issues: 4,
    high_count: 1,
    mid_count: 2,
    low_count: 1,
    llm_calls: 3,
    total_tokens_input: 5000,
    total_tokens_output: 800,
    detection_report:
      "detection_report" in opts
        ? opts.detection_report
        : {
            project_name: "测试项目",
            global_warnings: [
              { id: "g1", severity: "high", detector: "D7_platform_consistency", message: "全局警告" },
            ],
            requirement_groups: [
              {
                seq: 1,
                name: "需求 1",
                issues: [
                  { id: "x1", severity: "high", detector: "D1_numeric_consistency", message: "数值不一致" },
                  { id: "x2", severity: "mid", detector: "D4_vague_word", message: "模糊词" },
                ],
                severity_counts: { high: 1, mid: 1, low: 0 },
              },
              {
                seq: 2,
                name: "需求 2",
                issues: [
                  { id: "x3", severity: "low", detector: "D10_empty_reason", message: "理由为空" },
                ],
                severity_counts: { high: 0, mid: 0, low: 1 },
              },
            ],
          },
    error_message: opts.error_message ?? null,
    file: {
      id: "file-1",
      filename,
      size: 1024,
      mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      storage_path: "user-1/file-1.docx",
      uploaded_at: new Date("2026-05-03T09:59:00Z"),
      deleted_at: null,
      user_id: opts.user_id ?? "user-1",
    },
  };
}

function fakeFeedback(opts: { id?: string; isFp?: boolean; createdAt?: Date } = {}): Record<string, unknown> {
  return {
    id: opts.id ?? "fb-1",
    run_id: "run-abc123",
    issue_id: "x1",
    user_id: "user-1",
    is_false_positive: opts.isFp ?? true,
    note: null,
    created_at: opts.createdAt ?? new Date("2026-05-03T11:00:00Z"),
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

describe("POST /api/detect/[id]/feedback", () => {
  it("owner 标 issue 为误报 → 200 + IssueFeedback row + isFalsePositive=true", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(fakeRun({}));
    (db.issueFeedback.upsert as MockFn).mockResolvedValue(fakeFeedback({ isFp: true }));

    const res = await callPOST("run-abc123", {
      issue_id: "x1",
      is_false_positive: true,
      note: "客户已经口头确认了",
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body).toMatchObject({
      feedbackId: "fb-1",
      isFalsePositive: true,
    });
    expect(typeof body.createdAt).toBe("string");

    // upsert 调用参数检查
    expect(db.issueFeedback.upsert).toHaveBeenCalledWith({
      where: {
        run_id_issue_id_user_id: {
          run_id: "run-abc123",
          issue_id: "x1",
          user_id: "user-1",
        },
      },
      update: { is_false_positive: true, note: "客户已经口头确认了" },
      create: {
        run_id: "run-abc123",
        issue_id: "x1",
        user_id: "user-1",
        is_false_positive: true,
        note: "客户已经口头确认了",
      },
    });
  });

  it("重复点同一 issue → upsert 走 update(同一调用,不创新行)", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(fakeRun({}));
    // upsert 第一次返回 isFp=true
    (db.issueFeedback.upsert as MockFn)
      .mockResolvedValueOnce(fakeFeedback({ id: "fb-1", isFp: true }))
      .mockResolvedValueOnce(fakeFeedback({ id: "fb-1", isFp: true })); // 同 id,模拟 update

    const r1 = await callPOST("run-abc123", { issue_id: "x1", is_false_positive: true });
    const r2 = await callPOST("run-abc123", { issue_id: "x1", is_false_positive: true });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    const b1 = await r1.json();
    const b2 = await r2.json();
    // 同一 feedbackId(unique key 命中)
    expect(b1.feedbackId).toBe(b2.feedbackId);
    expect(db.issueFeedback.upsert).toHaveBeenCalledTimes(2);
  });

  it("撤销:isFalsePositive=false → upsert 同样接受", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(fakeRun({}));
    (db.issueFeedback.upsert as MockFn).mockResolvedValue(
      fakeFeedback({ id: "fb-1", isFp: false }),
    );

    const res = await callPOST("run-abc123", { issue_id: "x1", is_false_positive: false });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.isFalsePositive).toBe(false);

    // upsert 第二个分支
    const call = (db.issueFeedback.upsert as MockFn).mock.calls[0][0];
    expect(call.update.is_false_positive).toBe(false);
    expect(call.create.is_false_positive).toBe(false);
  });

  it("issue_id 不存在于报告 → 400 INVALID_ISSUE_ID + 不调 upsert", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(fakeRun({}));

    const res = await callPOST("run-abc123", { issue_id: "x999-fake", is_false_positive: true });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("INVALID_ISSUE_ID");
    expect(body.issue_id).toBe("x999-fake");

    expect(db.issueFeedback.upsert).not.toHaveBeenCalled();
  });

  it("issue_id 命中 global_warnings → 200(覆盖另一分支)", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(fakeRun({}));
    (db.issueFeedback.upsert as MockFn).mockResolvedValue(
      fakeFeedback({ id: "fb-g1", isFp: true }),
    );

    const res = await callPOST("run-abc123", { issue_id: "g1", is_false_positive: true });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.feedbackId).toBe("fb-g1");
    expect(db.issueFeedback.upsert).toHaveBeenCalledTimes(1);
  });

  it("run status = queued → 409 REPORT_NOT_READY + 不调 upsert", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(fakeRun({ status: "queued" }));

    const res = await callPOST("run-abc123", { issue_id: "x1", is_false_positive: true });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("REPORT_NOT_READY");
    expect(body.status).toBe("queued");

    expect(db.issueFeedback.upsert).not.toHaveBeenCalled();
  });

  it("run status = failed → 409 REPORT_NOT_READY", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(
      fakeRun({ status: "failed", error_message: "parse fail" }),
    );

    const res = await callPOST("run-abc123", { issue_id: "x1", is_false_positive: true });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("REPORT_NOT_READY");
    expect(body.status).toBe("failed");
  });

  it("跨用户标别人的 run → 403 FORBIDDEN", async () => {
    loginAs("user-2");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(fakeRun({ user_id: "user-1" }));

    const res = await callPOST("run-abc123", { issue_id: "x1", is_false_positive: true });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("FORBIDDEN");

    expect(db.issueFeedback.upsert).not.toHaveBeenCalled();
  });

  it("admin 跨用户 → 200(权限放行,user_id 写 admin 自己的 id)", async () => {
    loginAs("admin-x", "admin");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(fakeRun({ user_id: "user-1" }));
    (db.issueFeedback.upsert as MockFn).mockResolvedValue(
      fakeFeedback({ id: "fb-adm", isFp: true }),
    );

    const res = await callPOST("run-abc123", { issue_id: "x1", is_false_positive: true });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.feedbackId).toBe("fb-adm");

    // user_id 应该是 admin 的 id,不是 run 的 owner id
    const call = (db.issueFeedback.upsert as MockFn).mock.calls[0][0];
    expect(call.where.run_id_issue_id_user_id.user_id).toBe("admin-x");
    expect(call.create.user_id).toBe("admin-x");
  });

  it("不存在的 runId → 404 NOT_FOUND", async () => {
    loginAs("user-1");
    (db.detectionRun.findUnique as MockFn).mockResolvedValue(null);

    const res = await callPOST("run-nonexistent", { issue_id: "x1", is_false_positive: true });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("NOT_FOUND");

    expect(db.issueFeedback.upsert).not.toHaveBeenCalled();
  });

  it("未登录 → 401 UNAUTHORIZED + 不查 DB", async () => {
    (auth as unknown as MockFn).mockResolvedValue(null);

    const res = await callPOST("run-abc123", { issue_id: "x1", is_false_positive: true });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("UNAUTHORIZED");

    expect(db.detectionRun.findUnique).not.toHaveBeenCalled();
    expect(db.issueFeedback.upsert).not.toHaveBeenCalled();
  });

  it("body 缺 issue_id → 400 INVALID_BODY + zod 错误明细", async () => {
    loginAs("user-1");

    const res = await callPOST("run-abc123", { is_false_positive: true });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("INVALID_BODY");
    // zod flatten 后 fieldErrors 含 issue_id
    expect(body.details?.fieldErrors?.issue_id).toBeDefined();

    expect(db.detectionRun.findUnique).not.toHaveBeenCalled();
  });

  it("body 不是 JSON → 400 INVALID_BODY", async () => {
    loginAs("user-1");

    const res = await callPOST("run-abc123", null, { rawBody: "not-a-json{{" });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("INVALID_BODY");
  });
});
