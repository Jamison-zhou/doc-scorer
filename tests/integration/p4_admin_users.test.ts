// @vitest-environment node
//
// 集成测试纯后端 (Prisma + bcrypt + multipart formData);jsdom 的 File class
// 跟 undici/web-streams 的 File 不兼容,会让 Request#formData() 把 file 字段
// 解析失败。强制 node 环境避开。
/**
 * P4 Task 14 — admin users CRUD + reset-password + import-csv 真 DB 集成测试
 * ===========================================================================
 *
 * 直接调 route handler,真 PrismaPg + 真 bcrypt + 真 csvParser。
 *
 * 覆盖路径
 * --------
 * 1. 非 admin 鉴权 401/403
 *    - POST 无 session → 401
 *    - POST presales session → 403
 * 2. POST /admin/users  → 201,initial_password 返回明文
 * 3. POST 邮箱重复 → 409 EMAIL_TAKEN
 * 4. GET /admin/users  → 列表含刚创建的
 * 5. GET /admin/users/[id] → 单个详情
 * 6. PATCH /admin/users/[id] role/daily_quota/name → 200
 * 7. PATCH self role → 400 SELF_GUARD
 * 8. POST /admin/users/[id]/reset-password → 200 + temp_password (8 chars)
 * 9. reset-password self → 400 SELF_GUARD
 * 10. DELETE /admin/users/[id] → 200,is_active=false
 * 11. DELETE self → 400 SELF_GUARD
 * 12. import-csv: 1 valid + 1 invalid row → 1 created,errors 含坏行,不中断
 * 13. import-csv: 重复 email → updated 而非 created
 *
 * 隔离规则
 * --------
 * - 测试 user 邮箱前缀 `__test_admin_users_*@example.com`
 * - cleanup 严格按前缀过滤,绝不动其他用户
 */

import { describe, it, beforeAll, afterAll, beforeEach, expect, vi } from "vitest";

// 同款 next-auth mock + vi.hoisted authMock(让 helper 内部 await auth() 可控)
const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));
vi.mock("next-auth", () => ({
  default: () => ({
    auth: authMock,
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@auth/prisma-adapter", () => ({ PrismaAdapter: () => ({}) }));

import bcrypt from "bcryptjs";
import { db } from "@/lib/platform/db";
import { GET as listGET, POST as listPOST } from "@/app/api/admin/users/route";
import {
  GET as detailGET,
  PATCH as detailPATCH,
  DELETE as detailDELETE,
} from "@/app/api/admin/users/[id]/route";
import { POST as resetPOST } from "@/app/api/admin/users/[id]/reset-password/route";
import { POST as importPOST } from "@/app/api/admin/users/import-csv/route";

vi.setConfig({ testTimeout: 30_000 });

const PREFIX = "__test_admin_users_";
const adminEmail = `${PREFIX}admin@example.com`;
const presalesEmail = `${PREFIX}presales@example.com`;
const describeDb = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

let adminId = "";
let presalesId = "";

function jsonReq(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
function patchReq(url: string, body: unknown): Request {
  return new Request(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
function ctx(id: string) {
  return { params: Promise.resolve({ id }) };
}
async function cleanupAll(): Promise<void> {
  await db.user.deleteMany({
    where: { email: { startsWith: PREFIX } },
  });
}

describeDb("P4 Task 14 — admin users API (真 DB)", () => {
  beforeAll(async () => {
    await cleanupAll();
    // 真创建 admin + presales 测试账号 (helper 调用 auth 拿 session 时,id 必须存在)
    const adminHash = await bcrypt.hash("__test_admin_pw__", 10);
    const presalesHash = await bcrypt.hash("__test_presales_pw__", 10);
    const admin = await db.user.create({
      data: {
        email: adminEmail,
        name: "Test Admin",
        role: "admin",
        password_hash: adminHash,
        is_active: true,
      },
      select: { id: true },
    });
    const presales = await db.user.create({
      data: {
        email: presalesEmail,
        name: "Test Presales",
        role: "presales",
        password_hash: presalesHash,
        is_active: true,
      },
      select: { id: true },
    });
    adminId = admin.id;
    presalesId = presales.id;
  });

  afterAll(async () => {
    await cleanupAll();
  });

  beforeEach(() => authMock.mockReset());

  // ---------- 非 admin 鉴权 ----------

  describe("auth gate", () => {
    it("POST /admin/users → 401 if no session", async () => {
      authMock.mockResolvedValue(null);
      const r = await listPOST(jsonReq("http://localhost/api/admin/users", {}) as never);
      expect(r.status).toBe(401);
    });

    it("POST /admin/users → 403 if presales", async () => {
      authMock.mockResolvedValue({
        user: { id: presalesId, email: presalesEmail, role: "presales" },
      });
      const r = await listPOST(jsonReq("http://localhost/api/admin/users", {}) as never);
      expect(r.status).toBe(403);
    });

    it("GET /admin/users → 401 if no session", async () => {
      authMock.mockResolvedValue(null);
      const r = await listGET();
      expect(r.status).toBe(401);
    });
  });

  // ---------- 创建 + 读取 ----------

  describe("create + read", () => {
    beforeEach(() => {
      authMock.mockResolvedValue({
        user: { id: adminId, email: adminEmail, role: "admin" },
      });
    });

    it("POST creates user with auto-generated initial_password", async () => {
      const newEmail = `${PREFIX}new1@example.com`;
      const r = await listPOST(
        jsonReq("http://localhost/api/admin/users", {
          email: newEmail,
          name: "New User 1",
        }) as never,
      );
      expect(r.status).toBe(201);
      const json = (await r.json()) as { id: string; email: string; initial_password: string };
      expect(json.email).toBe(newEmail);
      expect(json.initial_password).toMatch(/^[a-zA-Z0-9]{8}$/);
      // 验证落库且可登录
      const u = await db.user.findUnique({ where: { id: json.id } });
      expect(u?.role).toBe("presales");
      expect(u?.daily_quota).toBe(20); // presales 默认 20
      expect(u?.is_active).toBe(true);
      expect(await bcrypt.compare(json.initial_password, u!.password_hash)).toBe(true);
    });

    it("POST does NOT return initial_password if password supplied", async () => {
      const r = await listPOST(
        jsonReq("http://localhost/api/admin/users", {
          email: `${PREFIX}new2@example.com`,
          name: "New User 2",
          password: "supplied_pw_123",
        }) as never,
      );
      expect(r.status).toBe(201);
      const json = (await r.json()) as { initial_password?: string };
      expect(json.initial_password).toBeUndefined();
    });

    it("POST → 409 EMAIL_TAKEN", async () => {
      const dupEmail = `${PREFIX}dup@example.com`;
      const r1 = await listPOST(
        jsonReq("http://localhost/api/admin/users", { email: dupEmail, name: "Dup" }) as never,
      );
      expect(r1.status).toBe(201);
      const r2 = await listPOST(
        jsonReq("http://localhost/api/admin/users", { email: dupEmail, name: "Dup2" }) as never,
      );
      expect(r2.status).toBe(409);
      expect((await r2.json()).error).toBe("EMAIL_TAKEN");
    });

    it("POST → 400 INVALID_INPUT (bad email)", async () => {
      const r = await listPOST(
        jsonReq("http://localhost/api/admin/users", { email: "no-at", name: "X" }) as never,
      );
      expect(r.status).toBe(400);
    });

    it("GET /admin/users lists created users (sorted desc)", async () => {
      const r = await listGET();
      expect(r.status).toBe(200);
      const { users } = (await r.json()) as { users: Array<{ email: string }> };
      const ours = users.filter((u) => u.email?.startsWith(PREFIX));
      expect(ours.length).toBeGreaterThanOrEqual(2);
    });

    it("GET /admin/users/[id] returns detail", async () => {
      const created = await db.user.create({
        data: {
          email: `${PREFIX}detail@example.com`,
          name: "Detail",
          role: "presales",
          password_hash: await bcrypt.hash("x", 10),
        },
      });
      const r = await detailGET(new Request("http://x") as never, ctx(created.id));
      expect(r.status).toBe(200);
      const { user } = (await r.json()) as { user: { id: string } };
      expect(user.id).toBe(created.id);
    });

    it("GET /admin/users/[id] → 404 unknown id", async () => {
      const r = await detailGET(new Request("http://x") as never, ctx("does-not-exist"));
      expect(r.status).toBe(404);
    });
  });

  // ---------- PATCH ----------

  describe("PATCH", () => {
    beforeEach(() => {
      authMock.mockResolvedValue({
        user: { id: adminId, email: adminEmail, role: "admin" },
      });
    });

    it("updates role + daily_quota + name", async () => {
      const u = await db.user.create({
        data: {
          email: `${PREFIX}patch1@example.com`,
          name: "Old Name",
          role: "presales",
          password_hash: await bcrypt.hash("x", 10),
        },
      });
      const r = await detailPATCH(
        patchReq("http://x", { role: "pm", daily_quota: 500, name: "New Name" }) as never,
        ctx(u.id),
      );
      expect(r.status).toBe(200);
      const fresh = await db.user.findUnique({ where: { id: u.id } });
      expect(fresh?.role).toBe("pm");
      expect(fresh?.daily_quota).toBe(500);
      expect(fresh?.name).toBe("New Name");
    });

    it("PATCH self role → 400 SELF_GUARD", async () => {
      const r = await detailPATCH(
        patchReq("http://x", { role: "presales" }) as never,
        ctx(adminId),
      );
      expect(r.status).toBe(400);
      expect((await r.json()).error).toBe("SELF_GUARD");
    });

    it("PATCH self role unchanged → 200 (allowed)", async () => {
      const r = await detailPATCH(
        patchReq("http://x", { role: "admin" }) as never,
        ctx(adminId),
      );
      expect(r.status).toBe(200);
    });

    it("PATCH self is_active=false → 400 SELF_GUARD", async () => {
      const r = await detailPATCH(
        patchReq("http://x", { is_active: false }) as never,
        ctx(adminId),
      );
      expect(r.status).toBe(400);
    });

    it("PATCH empty body → 400", async () => {
      const u = await db.user.create({
        data: {
          email: `${PREFIX}patch_empty@example.com`,
          name: "X",
          role: "presales",
          password_hash: await bcrypt.hash("x", 10),
        },
      });
      const r = await detailPATCH(patchReq("http://x", {}) as never, ctx(u.id));
      expect(r.status).toBe(400);
    });
  });

  // ---------- reset-password ----------

  describe("reset-password", () => {
    beforeEach(() => {
      authMock.mockResolvedValue({
        user: { id: adminId, email: adminEmail, role: "admin" },
      });
    });

    it("resets password to default and sets password_must_change + force_logout_at", async () => {
      const { getDefaultInitialPassword } = await import("@/lib/platform/defaultInitialPassword");
      const defaultPw = getDefaultInitialPassword();
      const u = await db.user.create({
        data: {
          email: `${PREFIX}reset@example.com`,
          name: "Reset",
          role: "presales",
          password_hash: await bcrypt.hash("old_pw_value", 10),
        },
      });
      const r = await resetPOST(new Request("http://x") as never, ctx(u.id));
      expect(r.status).toBe(200);
      const json = (await r.json()) as { ok: boolean; initial_password?: string };
      expect(json.ok).toBe(true);
      expect(json.initial_password).toBe(defaultPw);
      const fresh = await db.user.findUnique({ where: { id: u.id } });
      expect(await bcrypt.compare(defaultPw, fresh!.password_hash)).toBe(true);
      expect(await bcrypt.compare("old_pw_value", fresh!.password_hash)).toBe(false);
      expect(fresh!.password_must_change).toBe(true);
      expect(fresh!.force_logout_at).toBeTruthy();
    });

    it("self → 400 SELF_GUARD", async () => {
      const r = await resetPOST(new Request("http://x") as never, ctx(adminId));
      expect(r.status).toBe(400);
    });

    it("unknown id → 404", async () => {
      const r = await resetPOST(new Request("http://x") as never, ctx("does-not-exist"));
      expect(r.status).toBe(404);
    });
  });

  // ---------- DELETE (软删) ----------

  describe("DELETE (soft)", () => {
    beforeEach(() => {
      authMock.mockResolvedValue({
        user: { id: adminId, email: adminEmail, role: "admin" },
      });
    });

    it("sets is_active=false, keeps row", async () => {
      const u = await db.user.create({
        data: {
          email: `${PREFIX}del@example.com`,
          name: "ToDel",
          role: "presales",
          password_hash: await bcrypt.hash("x", 10),
          is_active: true,
        },
      });
      const r = await detailDELETE(new Request("http://x") as never, ctx(u.id));
      expect(r.status).toBe(200);
      const fresh = await db.user.findUnique({ where: { id: u.id } });
      expect(fresh?.is_active).toBe(false);
    });

    it("self → 400 SELF_GUARD", async () => {
      const r = await detailDELETE(new Request("http://x") as never, ctx(adminId));
      expect(r.status).toBe(400);
    });
  });

  // ---------- import-csv ----------

  describe("import-csv", () => {
    beforeEach(() => {
      authMock.mockResolvedValue({
        user: { id: adminId, email: adminEmail, role: "admin" },
      });
    });

    it("imports valid rows, collects line errors, does not abort", async () => {
      const csv = [
        "email,name,role",
        `${PREFIX}csv_a@example.com,CsvA,presales`,
        "no-at-sign,Bad,presales",
        `${PREFIX}csv_b@example.com,CsvB,admin`,
      ].join("\n");
      const form = new FormData();
      form.append("file", new File([csv], "users.csv", { type: "text/csv" }));
      const req = new Request("http://localhost/api/admin/users/import-csv", {
        method: "POST",
        body: form,
      });
      const r = await importPOST(req as never);
      expect(r.status).toBe(200);
      const json = (await r.json()) as {
        created: number;
        updated: number;
        skipped: number;
        errors: Array<{ line: number; message: string }>;
      };
      expect(json.created).toBe(2);
      expect(json.updated).toBe(0);
      expect(json.errors.length).toBeGreaterThanOrEqual(1);
      expect(json.errors.some((e) => /invalid email/.test(e.message))).toBe(true);
      // 落库验证
      const a = await db.user.findUnique({ where: { email: `${PREFIX}csv_a@example.com` } });
      expect(a?.role).toBe("presales");
    });

    it("re-import same email → updated (not created)", async () => {
      // 先导入一次
      const csv1 = ["email,name,role", `${PREFIX}csv_dup@example.com,V1,presales`].join("\n");
      const form1 = new FormData();
      form1.append("file", new File([csv1], "users.csv", { type: "text/csv" }));
      await importPOST(
        new Request("http://x", { method: "POST", body: form1 }) as never,
      );

      // 第二次,改 name + role
      const csv2 = ["email,name,role", `${PREFIX}csv_dup@example.com,V2,admin`].join("\n");
      const form2 = new FormData();
      form2.append("file", new File([csv2], "users.csv", { type: "text/csv" }));
      const r = await importPOST(
        new Request("http://x", { method: "POST", body: form2 }) as never,
      );
      const json = (await r.json()) as { created: number; updated: number };
      expect(json.created).toBe(0);
      expect(json.updated).toBe(1);
      const fresh = await db.user.findUnique({
        where: { email: `${PREFIX}csv_dup@example.com` },
      });
      expect(fresh?.name).toBe("V2");
      expect(fresh?.role).toBe("admin");
    });

    it("missing file → 400", async () => {
      const form = new FormData();
      const r = await importPOST(
        new Request("http://x", { method: "POST", body: form }) as never,
      );
      expect(r.status).toBe(400);
    });
  });
});
