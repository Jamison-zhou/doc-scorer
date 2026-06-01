import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { requirePermission } from "@/lib/platform/permissions";
import { BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import {
  buildAdminUserCreateData,
  buildAdminUserCreateResponse,
  createUserSchema,
  formatInitialPassword,
  getAdminUserQuota,
  normalizeUserEmail,
} from "./usersRouteModel";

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

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "validation failed" },
      { status: 400 },
    );
  }

  const { email, name, role, daily_quota, password } = parsed.data;
  const normalizedEmail = normalizeUserEmail(email);
  const existing = await db.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    return NextResponse.json({ error: "EMAIL_TAKEN", message: "该邮箱已注册" }, { status: 409 });
  }

  const initialPassword = password ?? formatInitialPassword(randomBytes(8));
  const passwordHash = await bcrypt.hash(initialPassword, BCRYPT_ROUNDS);
  const u = await db.user.create({
    data: buildAdminUserCreateData({
      email: normalizedEmail,
      name,
      role,
      dailyQuota: getAdminUserQuota({ role, daily_quota }),
      passwordHash,
    }),
    select: { id: true, email: true },
  });

  return NextResponse.json(
    buildAdminUserCreateResponse({ user: u, initialPassword, providedPassword: password }),
    { status: 201 },
  );
}
