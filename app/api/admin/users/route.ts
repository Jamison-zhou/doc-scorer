/**
 * GET /api/admin/users — 列表
 * POST /api/admin/users — 新建
 *
 * 鉴权:requireAdmin (P4 Task 0)。
 *
 * GET 返回所有用户(不分页 — 预期 < 200,M0 简化),只 select 必要字段
 * (排除 password_hash / emailVerified)。按 created_at desc。
 *
 * POST body:
 *   { email: string, name: string, role?: Role, daily_quota?: number, password?: string }
 *   - email/name 必填
 *   - role 默认 "presales"
 *   - daily_quota 默认 100
 *   - password 缺省 → 生成 8 位随机 → 返回明文 initial_password
 *
 * 响应:201 + { id, email, initial_password? }
 *   - 提供 password 时不返回 initial_password (admin 已知道)
 *   - 缺省生成时返回明文 (一次性,admin 自行告知用户)
 *
 * 错误:
 *   400 INVALID_INPUT (zod / email 缺失)
 *   409 EMAIL_TAKEN
 *   401/403 (helper)
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { requirePermission } from "@/lib/platform/permissions";
import { BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { optionalPasswordSchema } from "@/lib/platform/passwordSchema";
import { db } from "@/lib/platform/db";

// 当前可创建的 4 个活跃角色 (legacy product/product_new/region_pm/standards_pm 已合并到 pm)
const ROLES = [
  "presales",
  "pm",
  "director",
  "admin",
] as const;
const createSchema = z.object({
  email: z.string().email({ message: "email invalid" }),
  name: z.string().min(1, "name required").max(50),
  role: z.enum(ROLES).default("presales"),
  // null = 无上限 (admin/director/pm 默认); 售前默认 20
  daily_quota: z.number().int().min(0).nullable().optional(),
  password: optionalPasswordSchema,
});

export async function GET() {
  const a = await requirePermission("module:users");
  if (!a.ok) return a.response;
  const users = await db.user.findMany({
    select: {
      id: true,
      email: true,
      phone: true,
      name: true,
      role: true,
      avatar_url: true,
      is_active: true,
      daily_quota: true,
      last_login_at: true,
      created_at: true,
    },
    orderBy: { created_at: "desc" },
  });
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:user_create");
  if (!a.ok) return a.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", message: "body must be JSON" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }
  const { email, name, role, daily_quota, password } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await db.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    return NextResponse.json({ error: "EMAIL_TAKEN", message: "该邮箱已注册" }, { status: 409 });
  }

  const initial = password ?? generateInitialPassword();
  const password_hash = await bcrypt.hash(initial, BCRYPT_ROUNDS);
  // 配额规则: 显式传入用传入值; 未传 → presales=20, 其他=null (无上限)
  const finalQuota: number | null = daily_quota === undefined
    ? (role === "presales" ? 20 : null)
    : daily_quota;
  const u = await db.user.create({
    data: {
      email: normalizedEmail,
      name,
      role,
      daily_quota: finalQuota,
      password_hash,
      password_must_change: true, // admin 创建的用户首次登录必须改密
      is_active: true,
    },
    select: { id: true, email: true },
  });
  return NextResponse.json(
    {
      id: u.id,
      email: u.email,
      // password 是 admin 自填的就不回传 (避免日志泄漏);否则一次性返回生成的明文
      ...(password ? {} : { initial_password: initial }),
    },
    { status: 201 },
  );
}

/** 8 位随机密码 (字母 + 数字),sufficient for one-time initial。 */
function generateInitialPassword(): string {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  return Array.from(bytes).map(b => chars[b % chars.length]).join("");
}
