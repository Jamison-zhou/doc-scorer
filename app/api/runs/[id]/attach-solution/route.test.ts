/**
 * app/api/runs/[id]/attach-solution/route.test.ts
 *
 * P5 Phase A · Task 4 — POST /api/runs/[id]/attach-solution
 * 业务端给已完成 run 上传配套方案 docx (路由层契约测试)。
 *
 * mock 全套 platform 依赖:auth / db / storage / notifier。
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/platform/auth", () => ({
  auth: vi.fn(),
}));
vi.mock("@/lib/platform/db", () => ({
  db: {
    detectionRun: { findUnique: vi.fn() },
    uploadedFile: { create: vi.fn() },
    solution: { create: vi.fn() },
    projectCase: { create: vi.fn(), update: vi.fn() },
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
vi.mock("@/lib/platform/notifier", () => ({
  notifyAdmin: vi.fn(async () => {}),
}));

import { POST } from "@/app/api/runs/[id]/attach-solution/route";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { getStorage } from "@/lib/platform/storage";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type Mock = ReturnType<typeof vi.fn>;

function asMock(fn: unknown): Mock {
  return fn as Mock;
}

function makeReq(opts: {
  filename?: string;
  type?: string;
  body?: BodyInit | null;
  bytes?: number;
} = {}): Request {
  if (opts.body !== undefined) {
    return new Request("http://localhost/api/runs/abc/attach-solution", {
      method: "POST",
      body: opts.body,
    });
  }
  const filename = opts.filename ?? "solution.docx";
  const type = opts.type ?? DOCX_MIME;
  const bytes = opts.bytes ?? 1024;
  const buf = Buffer.alloc(bytes);
  buf.write("PK\x03\x04", 0);
  const blob = new Blob([buf], { type });
  const fd = new FormData();
  fd.append("file", blob, filename);
  return new Request("http://localhost/api/runs/abc/attach-solution", {
    method: "POST",
    body: fd,
  });
}

function makeCtx(id = "run-1") {
  return { params: Promise.resolve({ id }) };
}

function setupAuthAsUser(uid = "user-1", role: "presales" | "product" | "admin" = "presales") {
  asMock(auth).mockResolvedValue({
    user: { id: uid, email: "u@example.com", name: "U", role },
  });
}

const fakeStorage = {
  save: vi.fn(async (uid: string, fid: string, name: string) => `${uid}/${fid}_${name}`),
  read: vi.fn(),
  delete: vi.fn(),
  exists: vi.fn(),
  resolveAbsolute: vi.fn((p: string) => p),
};

function setupHappyDB(opts: { runHasCase?: boolean } = {}): void {
  const runHasCase = opts.runHasCase ?? false;
  asMock(db.detectionRun.findUnique).mockResolvedValue({
    id: "run-1",
    user_id: "user-1",
    status: "completed",
    file: { filename: "req.docx" },
    cases: runHasCase ? [{ id: "case-existing", solution_id: null }] : [],
  });
  fakeStorage.save.mockClear();
  fakeStorage.save.mockImplementation(
    async (uid: string, fid: string, name: string) => `${uid}/${fid}_${name}`,
  );
  asMock(getStorage).mockReturnValue(fakeStorage);

  asMock(db.uploadedFile.create).mockImplementation(
    async ({ data }: { data: { id: string; user_id: string; filename: string } }) => ({
      ...data,
      uploaded_at: new Date(),
      deleted_at: null,
      size: 1024,
      mime_type: DOCX_MIME,
      storage_path: `${data.user_id}/${data.id}.docx`,
    }),
  );
  asMock(db.solution.create).mockImplementation(
    async ({ data }: { data: { user_id: string; file_id: string; title: string } }) => ({
      id: "sol-new",
      ...data,
      created_at: new Date(),
      updated_at: new Date(),
      body: null,
      source: "paired",
    }),
  );
  asMock(db.projectCase.create).mockResolvedValue({ id: "case-new" });
  asMock(db.projectCase.update).mockResolvedValue({ id: "case-existing", solution_id: "sol-new" });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/runs/[id]/attach-solution — 鉴权与前置校验", () => {
  it("未登录 → 401 UNAUTHORIZED", async () => {
    asMock(auth).mockResolvedValue(null);
    const res = await POST(makeReq(), makeCtx());
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "UNAUTHORIZED" });
    expect(db.detectionRun.findUnique).not.toHaveBeenCalled();
  });

  it("run 不存在 → 404 RUN_NOT_FOUND", async () => {
    setupAuthAsUser();
    asMock(db.detectionRun.findUnique).mockResolvedValue(null);
    const res = await POST(makeReq(), makeCtx());
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "RUN_NOT_FOUND" });
  });

  it("非 owner 且非 admin → 403 FORBIDDEN", async () => {
    setupAuthAsUser("intruder", "presales");
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      id: "run-1",
      user_id: "real-owner",
      status: "completed",
      file: { filename: "x.docx" },
      cases: [],
    });
    const res = await POST(makeReq(), makeCtx());
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "FORBIDDEN" });
  });

  it("admin 可访问任意 run", async () => {
    setupAuthAsUser("admin-1", "admin");
    setupHappyDB();
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      id: "run-1",
      user_id: "other-user",
      status: "completed",
      file: { filename: "req.docx" },
      cases: [],
    });
    const res = await POST(makeReq(), makeCtx());
    expect(res.status).toBe(201);
  });

  it("run.status !== completed → 400 RUN_NOT_COMPLETED", async () => {
    setupAuthAsUser();
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      id: "run-1",
      user_id: "user-1",
      status: "queued",
      file: { filename: "x.docx" },
      cases: [],
    });
    const res = await POST(makeReq(), makeCtx());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "RUN_NOT_COMPLETED" });
  });

  it("run 已有 case + 已挂方案 → 409 SOLUTION_ALREADY_ATTACHED", async () => {
    setupAuthAsUser();
    asMock(db.detectionRun.findUnique).mockResolvedValue({
      id: "run-1",
      user_id: "user-1",
      status: "completed",
      file: { filename: "x.docx" },
      cases: [{ id: "case-1", solution_id: "sol-old" }],
    });
    const res = await POST(makeReq(), makeCtx());
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "SOLUTION_ALREADY_ATTACHED" });
  });
});

describe("POST /api/runs/[id]/attach-solution — 文件校验", () => {
  it("缺 file 字段 → 400 MISSING_FILE", async () => {
    setupAuthAsUser();
    setupHappyDB();
    const fd = new FormData();
    fd.append("notfile", "hello");
    const req = new Request("http://localhost/api/runs/abc/attach-solution", {
      method: "POST",
      body: fd,
    });
    const res = await POST(req, makeCtx());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "MISSING_FILE" });
  });

  it("非 docx (mime + 后缀都不对) → 400 INVALID_FILE_TYPE", async () => {
    setupAuthAsUser();
    setupHappyDB();
    const res = await POST(
      makeReq({ filename: "notes.txt", type: "text/plain" }),
      makeCtx(),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "INVALID_FILE_TYPE" });
  });

  it("非标准 mime 但 .docx 后缀 → 通过 (后缀兜底)", async () => {
    setupAuthAsUser();
    setupHappyDB();
    const res = await POST(
      makeReq({ filename: "good.docx", type: "application/octet-stream" }),
      makeCtx(),
    );
    expect(res.status).toBe(201);
  });
});

describe("POST /api/runs/[id]/attach-solution — happy path", () => {
  it("happy path: run 已有 case 但无方案 → 用 update 挂上,返回 caseId/solutionId/fileId", async () => {
    setupAuthAsUser();
    setupHappyDB({ runHasCase: true });
    const res = await POST(makeReq({ filename: "方案-A.docx" }), makeCtx());
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      caseId: "case-existing",
      solutionId: "sol-new",
    });
    expect(typeof body.fileId).toBe("string");
    expect(body.fileId.length).toBeGreaterThan(0);

    // 走的是 update 不是 create
    expect(db.projectCase.update).toHaveBeenCalledOnce();
    expect(db.projectCase.create).not.toHaveBeenCalled();
    const updateArg = asMock(db.projectCase.update).mock.calls[0][0];
    expect(updateArg.where).toEqual({ id: "case-existing" });
    expect(updateArg.data.solution_id).toBe("sol-new");

    // solution.title 已剥后缀
    const solCreate = asMock(db.solution.create).mock.calls[0][0];
    expect(solCreate.data.title).toBe("方案-A");
    expect(solCreate.data.source).toBe("paired");
  });

  it("happy path: run 还没 case → 新建 case + Solution + 关联", async () => {
    setupAuthAsUser();
    setupHappyDB({ runHasCase: false });
    const res = await POST(makeReq({ filename: "方案-B.docx" }), makeCtx("run-1"));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      caseId: "case-new",
      solutionId: "sol-new",
    });

    expect(db.projectCase.create).toHaveBeenCalledOnce();
    expect(db.projectCase.update).not.toHaveBeenCalled();
    const createArg = asMock(db.projectCase.create).mock.calls[0][0];
    expect(createArg.data.requirement_run_id).toBe("run-1");
    expect(createArg.data.solution_id).toBe("sol-new");
    expect(createArg.data.source).toBe("auto");
    expect(createArg.data.outcome).toBe("draft");
    // title 用 run.file.filename 剥后缀 = "req"
    expect(createArg.data.title).toBe("req");

    // storage.save 收到了正确参数
    expect(fakeStorage.save).toHaveBeenCalledOnce();
    const [uid, fid, name] = fakeStorage.save.mock.calls[0];
    expect(uid).toBe("user-1");
    expect(typeof fid).toBe("string");
    expect(name).toBe("方案-B.docx");
  });
});
