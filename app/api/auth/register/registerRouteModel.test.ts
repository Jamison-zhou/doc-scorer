import { describe, expect, it } from "vitest";
import {
  RegisterError,
  buildAccountTakenBody,
  buildRegisterRateLimitKey,
  buildRosterLookupWhere,
  buildRosterUpdateData,
  buildUserCreateData,
  getRegisterAccount,
  getRegisterErrorStatus,
  getRetryAfterSeconds,
  getRosterMatchBlocker,
  getTransactionRosterBlocker,
  getUniqueConflictBody,
  registerSchema,
} from "./registerRouteModel";

describe("register route model", () => {
  it("validates register input and rejects invalid account formats", () => {
    expect(
      registerSchema.safeParse({
        account: "user@example.com",
        password: "secret123",
        department: "售前",
        name: "张三",
      }).success,
    ).toBe(true);

    const parsed = registerSchema.safeParse({
      account: "not-an-account",
      password: "secret123",
      department: "售前",
      name: "张三",
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toEqual(["account"]);
    }
  });

  it("normalizes email and phone accounts", () => {
    expect(getRegisterAccount(" User@Example.COM ")).toEqual({
      isEmail: true,
      accountField: "email",
      accountValue: "user@example.com",
    });
    expect(getRegisterAccount("18800000001")).toEqual({
      isEmail: false,
      accountField: "phone",
      accountValue: "18800000001",
    });
  });

  it("builds rate-limit and roster lookup helpers", () => {
    expect(buildRegisterRateLimitKey(new Headers({ "x-forwarded-for": " 1.2.3.4, 5.6.7.8 " }))).toBe(
      "register:1.2.3.4",
    );
    expect(buildRegisterRateLimitKey(new Headers())).toBe("register:unknown");
    expect(getRetryAfterSeconds(1_001)).toBe(2);
    expect(buildRosterLookupWhere({ department: "售前", name: "张三" })).toEqual({
      department: "售前",
      name: "张三",
      is_active: true,
    });
  });

  it("returns roster blockers for empty, ambiguous, and already-bound matches", () => {
    expect(getRosterMatchBlocker([], "张三")).toEqual({
      status: 404,
      body: { error: "ROSTER_NOT_FOUND", message: '该部门未找到姓名"张三"，请联系管理员核实' },
    });
    expect(
      getRosterMatchBlocker(
        [
          { id: "r1", user_id: null },
          { id: "r2", user_id: null },
        ],
        "张三",
      ),
    ).toEqual({
      status: 409,
      body: { error: "ROSTER_AMBIGUOUS", message: '该部门"张三"匹配多人，请联系管理员人工核实' },
    });
    expect(getRosterMatchBlocker([{ id: "r1", user_id: "u1" }], "张三")).toEqual({
      status: 409,
      body: { error: "ROSTER_ALREADY_REGISTERED", message: '"张三"已注册过账号，请直接登录或联系管理员' },
    });
    expect(getRosterMatchBlocker([{ id: "r1", user_id: null }], "张三")).toBeNull();
  });

  it("returns transaction blockers when roster state changes", () => {
    expect(getTransactionRosterBlocker(null, "张三")).toEqual(
      new RegisterError("ROSTER_NOT_FOUND", "花名册条目已失效"),
    );
    expect(getTransactionRosterBlocker({ user_id: null, is_active: false }, "张三")).toEqual(
      new RegisterError("ROSTER_NOT_FOUND", "花名册条目已失效"),
    );
    expect(getTransactionRosterBlocker({ user_id: "u1", is_active: true }, "张三")).toEqual(
      new RegisterError("ROSTER_ALREADY_REGISTERED", '"张三"已被注册'),
    );
    expect(getTransactionRosterBlocker({ user_id: null, is_active: true }, "张三")).toBeNull();
  });

  it("builds user and roster update payloads", () => {
    expect(
      buildUserCreateData({
        account: getRegisterAccount("USER@example.com"),
        name: "张三",
        passwordHash: "hash",
      }),
    ).toEqual({
      email: "user@example.com",
      phone: null,
      name: "张三",
      password_hash: "hash",
      role: "presales",
      is_active: true,
    });
    expect(
      buildUserCreateData({
        account: getRegisterAccount("18800000001"),
        name: "张三",
        passwordHash: "hash",
      }),
    ).toMatchObject({ email: null, phone: "18800000001" });
    expect(buildRosterUpdateData("u1")).toEqual({ user_id: "u1" });
  });

  it("maps register and unique-conflict errors to response bodies", () => {
    expect(getRegisterErrorStatus(new RegisterError("ROSTER_NOT_FOUND", "missing"))).toBe(404);
    expect(getRegisterErrorStatus(new RegisterError("ROSTER_ALREADY_REGISTERED", "taken"))).toBe(409);
    expect(buildAccountTakenBody(true)).toEqual({ error: "ACCOUNT_TAKEN", message: "该邮箱已注册" });
    expect(buildAccountTakenBody(false)).toEqual({ error: "ACCOUNT_TAKEN", message: "该手机号已注册" });
    expect(getUniqueConflictBody({ code: "P2002", meta: { target: ["email"] } }, true)).toEqual(
      buildAccountTakenBody(true),
    );
    expect(getUniqueConflictBody({ code: "P2002", meta: { target: ["name"] } }, true)).toEqual({
      error: "CONFLICT",
      message: "唯一性冲突",
    });
    expect(getUniqueConflictBody({ code: "P2003" }, true)).toBeNull();
  });
});
