/**
 * POST /api/auth/register —— 花名册式注册(P4 W2)
 *
 * 流程:
 *   1. zod 校验:account(邮箱 OR 手机号)+ password + department + name
 *   2. 花名册查询 EmployeeRoster.findMany({ department, name, is_active, user_id: null })
 *      - 0 hits → ROSTER_NOT_FOUND(姓名不在该部门花名册)
 *      - >1 hits → ROSTER_AMBIGUOUS(同名,联系管理员)— Q1=B 容忍同名场景
 *      - 1 hit + user_id 已绑 → ROSTER_ALREADY_REGISTERED(该姓名已注册)
 *   3. 检查 account 唯一(email 或 phone 已被注册 → ACCOUNT_TAKEN)
 *   4. bcrypt.hash(password)
 *   5. db.transaction:
 *      - User.create({ email | phone, name, password_hash, role: presales })
 *      - EmployeeRoster.update({ id }, { user_id: user.id })
 *   6. 返回 201 + { userId }(不自动登录,前端跳 /login)
 *
 * 错误响应:统一 { error: <CODE>, message?: <human> }
 *   400 INVALID_INPUT          zod 失败
 *   404 ROSTER_NOT_FOUND       姓名不在花名册
 *   409 ROSTER_AMBIGUOUS       同部门多个同名(联系管理员)
 *   409 ROSTER_ALREADY_REGISTERED 该花名册条目已被注册
 *   409 ACCOUNT_TAKEN          email 或 phone 已存在
 *   500 INTERNAL_ERROR         其他
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/platform/db";
import { BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { passwordSchema } from "@/lib/platform/passwordSchema";
import { checkRateLimit } from "@/lib/platform/rateLimitMiddleware";

// 中国大陆手机号正则(简化版,11 位 1 开头)
const PHONE_RE = /^1[3-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

const registerSchema = z
  .object({
    account: z.string().min(1, "账号不能为空"),
    password: passwordSchema,
    department: z.string().min(1, "请选择部门"),
    name: z.string().min(1, "请输入姓名").max(20, "姓名过长"),
  })
  .refine(
    (data) => EMAIL_RE.test(data.account) || PHONE_RE.test(data.account),
    { message: "账号必须是邮箱或 11 位手机号", path: ["account"] },
  );

export async function POST(req: Request): Promise<Response> {
  // IP-based 速率限制：5 次 / 分钟 / IP（防暴力注册）
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rl = checkRateLimit({ key: `register:${ip}`, max: 5, windowMs: 60_000 });
  if (!rl.allowed) {
    const retryAfterSec = Math.ceil(rl.resetMs / 1000);
    return NextResponse.json(
      { error: "RATE_LIMITED", message: "注册请求过于频繁，请稍后再试" },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "请求体不是有效 JSON" }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = parsed.error.issues[0];
    return NextResponse.json(
      { error: "INVALID_INPUT", message: firstErr?.message ?? "输入校验失败" },
      { status: 400 },
    );
  }
  const { account, password, department, name } = parsed.data;

  const isEmail = EMAIL_RE.test(account);
  const accountField: "email" | "phone" = isEmail ? "email" : "phone";
  const accountValue = isEmail ? account.trim().toLowerCase() : account.trim();

  // 1. 花名册校验
  const matches = await db.employeeRoster.findMany({
    where: {
      department,
      name,
      is_active: true,
    },
  });
  if (matches.length === 0) {
    return NextResponse.json(
      { error: "ROSTER_NOT_FOUND", message: `该部门未找到姓名"${name}",请联系管理员核实` },
      { status: 404 },
    );
  }
  if (matches.length > 1) {
    return NextResponse.json(
      { error: "ROSTER_AMBIGUOUS", message: `该部门"${name}"匹配多人,请联系管理员人工核实` },
      { status: 409 },
    );
  }
  const rosterEntry = matches[0];
  if (rosterEntry.user_id) {
    return NextResponse.json(
      { error: "ROSTER_ALREADY_REGISTERED", message: `"${name}"已注册过账号,请直接登录或联系管理员` },
      { status: 409 },
    );
  }

  // 2. account 唯一性检查
  const existing = await db.user.findUnique({
    where: accountField === "email" ? { email: accountValue } : { phone: accountValue },
  });
  if (existing) {
    return NextResponse.json(
      { error: "ACCOUNT_TAKEN", message: isEmail ? "该邮箱已注册" : "该手机号已注册" },
      { status: 409 },
    );
  }

  // 3. bcrypt
  const password_hash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  // 4. 事务:创建 User + 绑定花名册 (TOCTOU 修复)
  // 把 account 唯一性 + roster 状态二次校验都放进事务,read-committed 隔离下
  // 仍可能 race,但靠 DB unique 约束 + try/catch P2002 兜底翻译为友好错误
  try {
    const newUser = await db.$transaction(async (tx) => {
      // 事务内重新校验 (避免 SELECT-then-INSERT 期间被并发抢占)
      const stillFree = await tx.employeeRoster.findUnique({
        where: { id: rosterEntry.id },
        select: { user_id: true, is_active: true },
      });
      if (!stillFree || !stillFree.is_active) {
        throw new RegisterError("ROSTER_NOT_FOUND", "花名册条目已失效");
      }
      if (stillFree.user_id) {
        throw new RegisterError("ROSTER_ALREADY_REGISTERED", `"${name}"已被注册`);
      }
      const u = await tx.user.create({
        data: {
          email: accountField === "email" ? accountValue : null,
          phone: accountField === "phone" ? accountValue : null,
          name,
          password_hash,
          role: "presales",
          is_active: true,
        },
      });
      await tx.employeeRoster.update({
        where: { id: rosterEntry.id },
        data: { user_id: u.id },
      });
      return u;
    });
    return NextResponse.json({ userId: newUser.id }, { status: 201 });
  } catch (e) {
    if (e instanceof RegisterError) {
      const status = e.code === "ROSTER_NOT_FOUND" ? 404 : 409;
      return NextResponse.json({ error: e.code, message: e.message }, { status });
    }
    // Prisma P2002: unique constraint violation (并发注册同 email/phone)
    const err = e as { code?: string; meta?: { target?: string[] } };
    if (err?.code === "P2002") {
      const target = err.meta?.target ?? [];
      if (target.includes("email") || target.includes("phone")) {
        return NextResponse.json(
          { error: "ACCOUNT_TAKEN", message: isEmail ? "该邮箱已注册" : "该手机号已注册" },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: "CONFLICT", message: "唯一性冲突" }, { status: 409 });
    }
    console.error('[register] unexpected error:', e);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "注册失败,请稍后重试" },
      { status: 500 },
    );
  }
}

class RegisterError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = "RegisterError";
  }
}
