import { describe, it, expect } from "vitest";
import { Prisma } from "@/lib/generated/prisma";

/**
 * P3 Task 2 schema verification.
 *
 * 注意：本测试不实例化 PrismaClient（Prisma 7 的新 "client" runtime 在 Node.js
 * 直接 import 时需要 driver adapter，db.ts 的实例化层超出 Task 2 范围）。
 * 改用 Prisma.dmmf 静态校验 schema 是否包含 P3 新增的 model 与字段。
 */

const dmmfModels = Prisma.dmmf.datamodel.models;
const modelByName = (name: string) => dmmfModels.find((m) => m.name === name);

describe("P3 schema additions", () => {
  it("LoginAttempt model exists with required fields", () => {
    const m = modelByName("LoginAttempt");
    expect(m).toBeDefined();
    const fieldNames = m!.fields.map((f) => f.name);
    expect(fieldNames).toEqual(
      expect.arrayContaining(["id", "email", "ip", "success", "failureReason", "attemptedAt"]),
    );
  });

  it("Account model (NextAuth v5) exists with required fields", () => {
    const m = modelByName("Account");
    expect(m).toBeDefined();
    const fieldNames = m!.fields.map((f) => f.name);
    expect(fieldNames).toEqual(
      expect.arrayContaining([
        "id",
        "userId",
        "type",
        "provider",
        "providerAccountId",
        "refresh_token",
        "access_token",
        "expires_at",
        "token_type",
        "scope",
        "id_token",
        "session_state",
      ]),
    );
  });

  it("VerificationToken model (NextAuth) exists with required fields", () => {
    const m = modelByName("VerificationToken");
    expect(m).toBeDefined();
    const fieldNames = m!.fields.map((f) => f.name);
    expect(fieldNames).toEqual(expect.arrayContaining(["identifier", "token", "expires"]));
  });

  it("Session model upgraded to NextAuth v5 (sessionToken/userId/expires)", () => {
    const m = modelByName("Session");
    expect(m).toBeDefined();
    const fieldNames = m!.fields.map((f) => f.name);
    expect(fieldNames).toEqual(
      expect.arrayContaining(["id", "sessionToken", "userId", "expires", "user"]),
    );
    // P1 的旧字段必须已被移除
    expect(fieldNames).not.toContain("user_id");
    expect(fieldNames).not.toContain("expires_at");
  });

  it("User model has emailVerified + accounts/sessions back-relations", () => {
    const m = modelByName("User");
    expect(m).toBeDefined();
    const fieldNames = m!.fields.map((f) => f.name);
    expect(fieldNames).toContain("emailVerified");
    expect(fieldNames).toContain("accounts");
    expect(fieldNames).toContain("sessions");
  });
});
