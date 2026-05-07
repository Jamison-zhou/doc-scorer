/**
 * app/api/detect/preflight/route.test.ts
 *
 * POST /api/detect/preflight 路由层契约测试。
 *
 * 功能:
 *   上传前大变更检测预检（纯只读，不写 DB、不入队、不计配额）。
 *   接收新版 docx + prev_run_id，返回 changeMagnitude + recommended 模式。
 *
 * 覆盖:
 *   - 未登录 → 401
 *   - 缺 file 字段 → 400 MISSING_FILE
 *   - 缺 prev_run_id → 400 MISSING_PREV_RUN_ID
 *   - prev_run 不属于当前用户 → 400 PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED
 *   - prev_run status≠completed → 400 PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED
 *   - parseDocument 抛错 → 400 PARSE_FAILED（不暴露内部错误信息作为 error code）
 *   - changeMagnitude.isLarge=true → recommended='baseline'
 *   - changeMagnitude.isLarge=false → recommended='verification'
 *   - prev.extracted_text=null → oldText='' → 不抛 NaN
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/platform/auth", () => ({
  auth: vi.fn(),
}));
vi.mock("@/lib/platform/db", () => ({
  db: {
    detectionRun: {
      findUnique: vi.fn(),
    },
  },
}));
vi.mock("@/lib/platform/docParser", () => ({
  parseDocument: vi.fn(),
}));
vi.mock("@/lib/domain/changeDetector", () => ({
  detectChangeMagnitude: vi.fn(),
}));

import { POST } from "@/app/api/detect/preflight/route";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { parseDocument } from "@/lib/platform/docParser";
import { detectChangeMagnitude } from "@/lib/domain/changeDetector";

type Mock = ReturnType<typeof vi.fn>;
function asMock(fn: unknown): Mock {
  return fn as Mock;
}

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** 构造带 file + prev_run_id 的 multipart 请求 */
function makePreflightReq(opts: {
  hasFile?: boolean;
  hasPrevRunId?: boolean;
  prevRunId?: string;
  fileContent?: string;
} = {}): Request {
  const {
    hasFile = true,
    hasPrevRunId = true,
    prevRunId = "prev-run-1",
    fileContent = "PK\x03\x04hello",
  } = opts;

  const fd = new FormData();
  if (hasFile) {
    const buf = Buffer.from(fileContent);
    const blob = new Blob([buf], { type: DOCX_MIME });
    fd.append("file", blob, "new-version.docx");
  }
  if (hasPrevRunId) {
    fd.append("prev_run_id", prevRunId);
  }
  return new Request("http://localhost/api/detect/preflight", {
    method: "POST",
    body: fd,
  });
}

const PREV_RUN_COMPLETED = {
  id: "prev-run-1",
  user_id: "user-1",
  status: "completed",
  // 50+ 字符避免触发 A13 空文本兜底; 真实 docx extracted_text 通常 ≥1000 字符
  extracted_text: "原始文档内容：第一章 项目背景。本项目旨在为客户提供一站式数字化解决方案，覆盖供应链、销售管理、客户服务等模块。整体规划分三期实施。",
};

function setupAuth(uid = "user-1") {
  asMock(auth).mockResolvedValue({
    user: { id: uid, email: "u@example.com", name: "U", role: "presales" },
  });
}

function setupHappyDB(): void {
  asMock(db.detectionRun.findUnique).mockResolvedValue(PREV_RUN_COMPLETED);
}

function setupHappyParser(text = "新版文档内容"): void {
  asMock(parseDocument).mockResolvedValue({ text, format: "docx" });
}

function setupHappyChangeDetector(isLarge = false): void {
  asMock(detectChangeMagnitude).mockReturnValue({
    isLarge,
    addedChars: isLarge ? 5000 : 100,
    removedChars: isLarge ? 3000 : 50,
    ratio: isLarge ? 0.8 : 0.05,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/detect/preflight — 鉴权与前置校验", () => {
  it("未登录 → 401 UNAUTHORIZED", async () => {
    asMock(auth).mockResolvedValue(null);

    const res = await POST(makePreflightReq());

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, error: "UNAUTHORIZED" });
    expect(db.detectionRun.findUnique).not.toHaveBeenCalled();
  });

  it("缺 file 字段 → 400 MISSING_FILE", async () => {
    setupAuth();

    const res = await POST(makePreflightReq({ hasFile: false }));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, error: "MISSING_FILE" });
  });

  it("缺 prev_run_id → 400 MISSING_PREV_RUN_ID", async () => {
    setupAuth();

    const res = await POST(makePreflightReq({ hasPrevRunId: false }));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, error: "MISSING_PREV_RUN_ID" });
  });

  it("prev_run 不属于当前用户 → 400 PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED", async () => {
    setupAuth("user-1");
    // prev run 属于另一个用户
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      ...PREV_RUN_COMPLETED,
      user_id: "other-user",
    });

    const res = await POST(makePreflightReq());

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({
      ok: false,
      error: "PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED",
    });
  });

  it("prev_run status≠completed → 400 PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED", async () => {
    setupAuth();
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      ...PREV_RUN_COMPLETED,
      status: "running",
    });

    const res = await POST(makePreflightReq());

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({
      ok: false,
      error: "PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED",
    });
  });

  it("parseDocument 抛错 → 400，error 字段以 PARSE_FAILED 开头（不直接暴露内部错误码）", async () => {
    setupAuth();
    setupHappyDB();
    asMock(parseDocument).mockRejectedValue(new Error("Unsupported format: xyz"));

    const res = await POST(makePreflightReq());

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    // error 字段以 PARSE_FAILED 开头（源码拼接了具体 message，但 error code 本身是 PARSE_FAILED 前缀）
    expect(body.error).toMatch(/^PARSE_FAILED/);
  });
});

describe("POST /api/detect/preflight — 变更幅度判断与推荐模式", () => {
  it("changeMagnitude.isLarge=true → recommended='baseline'", async () => {
    setupAuth();
    setupHappyDB();
    setupHappyParser("新文档全文");
    setupHappyChangeDetector(true);

    const res = await POST(makePreflightReq());

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.recommended).toBe("baseline");
    expect(body.changeMagnitude.isLarge).toBe(true);
  });

  it("changeMagnitude.isLarge=false → recommended='verification'", async () => {
    setupAuth();
    setupHappyDB();
    setupHappyParser("新文档全文");
    setupHappyChangeDetector(false);

    const res = await POST(makePreflightReq());

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.recommended).toBe("verification");
    expect(body.changeMagnitude.isLarge).toBe(false);
  });

  it("prev.extracted_text=null/极短 → 直接推 baseline (A13 空文本兜底)", async () => {
    setupAuth();
    // prev run extracted_text 为 null（旧数据 / D0 失败）
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      ...PREV_RUN_COMPLETED,
      extracted_text: null,
    });
    setupHappyParser("全新文档内容");

    const res = await POST(makePreflightReq());

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    // A13 修复: 直接推 baseline + reason 说清原因, 不再调 detectChangeMagnitude
    expect(body.recommended).toBe("baseline");
    expect(body.changeMagnitude.reason).toContain("上版无可比对文本");
    expect(asMock(detectChangeMagnitude)).not.toHaveBeenCalled();
  });
});
