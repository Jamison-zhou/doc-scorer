/**
 * app/api/cases/mine/route.test.ts
 *
 * P5 Phase A · Task 4 — GET /api/cases/mine
 * 当前用户的 case 列表 (mock auth + db)。
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/platform/auth", () => ({
  auth: vi.fn(),
}));
vi.mock("@/lib/platform/db", () => ({
  db: {
    projectCase: { findMany: vi.fn() },
  },
}));

import { GET } from "@/app/api/cases/mine/route";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

type Mock = ReturnType<typeof vi.fn>;
const asMock = (fn: unknown): Mock => fn as Mock;

function makeReq(query = ""): Request {
  return new Request(`http://localhost/api/cases/mine${query}`);
}

function setupAuthAsUser(uid = "user-1") {
  asMock(auth).mockResolvedValue({
    user: { id: uid, email: "u@example.com", name: "U", role: "presales" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/cases/mine", () => {
  it("未登录 → 401 UNAUTHORIZED", async () => {
    asMock(auth).mockResolvedValue(null);
    const res = await GET(makeReq());
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "UNAUTHORIZED" });
    expect(db.projectCase.findMany).not.toHaveBeenCalled();
  });

  it("登录 + 0 case → 返 { items: [], hasMore: false }", async () => {
    setupAuthAsUser();
    asMock(db.projectCase.findMany).mockResolvedValue([]);
    const res = await GET(makeReq());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ items: [], hasMore: false });
  });

  it("登录 + N case → 返 N 条,字段映射正确", async () => {
    setupAuthAsUser();
    const now = new Date("2026-05-04T10:00:00Z");
    const earlier = new Date("2026-05-03T10:00:00Z");
    asMock(db.projectCase.findMany).mockResolvedValue([
      {
        id: "case-1",
        title: "新案例",
        outcome: "draft",
        solution_id: "sol-1",
        created_at: now,
        requirement_run_id: "run-1",
      },
      {
        id: "case-2",
        title: "旧案例",
        outcome: "won",
        solution_id: null,
        created_at: earlier,
        requirement_run_id: "run-2",
      },
    ]);
    const res = await GET(makeReq());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(2);
    expect(body.items[0]).toEqual({
      caseId: "case-1",
      runId: "run-1",
      title: "新案例",
      outcome: "draft",
      hasSolution: true,
      createdAt: now.toISOString(),
    });
    expect(body.items[1]).toEqual({
      caseId: "case-2",
      runId: "run-2",
      title: "旧案例",
      outcome: "won",
      hasSolution: false,
      createdAt: earlier.toISOString(),
    });
  });

  // 注: cursor pagination (#21) — take 实际是 limit + 1 用于探测 hasMore
  it("findMany 按 user_id 过滤 + created_at desc + take = limit+1 (默认 limit 20 → take 21)", async () => {
    setupAuthAsUser("user-foo");
    asMock(db.projectCase.findMany).mockResolvedValue([]);
    await GET(makeReq());
    const arg = asMock(db.projectCase.findMany).mock.calls[0][0];
    expect(arg.where).toEqual({ requirement_run: { user_id: "user-foo" } });
    expect(arg.orderBy).toEqual({ created_at: "desc" });
    expect(arg.take).toBe(21);
  });

  it("limit query 校验:limit=10 → take=11 (limit+1 探 hasMore)", async () => {
    setupAuthAsUser();
    asMock(db.projectCase.findMany).mockResolvedValue([]);
    await GET(makeReq("?limit=10"));
    expect(asMock(db.projectCase.findMany).mock.calls[0][0].take).toBe(11);
  });

  it("limit query 校验:limit=999 → 上限 100 → take=101", async () => {
    setupAuthAsUser();
    asMock(db.projectCase.findMany).mockResolvedValue([]);
    await GET(makeReq("?limit=999"));
    expect(asMock(db.projectCase.findMany).mock.calls[0][0].take).toBe(101);
  });

  it("limit query 校验:limit=0 → 下限 1 → take=2", async () => {
    setupAuthAsUser();
    asMock(db.projectCase.findMany).mockResolvedValue([]);
    await GET(makeReq("?limit=0"));
    expect(asMock(db.projectCase.findMany).mock.calls[0][0].take).toBe(2);
  });

  it("limit query 校验:limit=abc → 默认 limit 20 → take=21 (NaN fallback)", async () => {
    setupAuthAsUser();
    asMock(db.projectCase.findMany).mockResolvedValue([]);
    await GET(makeReq("?limit=abc"));
    expect(asMock(db.projectCase.findMany).mock.calls[0][0].take).toBe(21);
  });

  it("响应头有 Cache-Control: no-store", async () => {
    setupAuthAsUser();
    asMock(db.projectCase.findMany).mockResolvedValue([]);
    const res = await GET(makeReq());
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
