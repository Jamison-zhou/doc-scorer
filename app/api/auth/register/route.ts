import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/platform/db";
import { BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { checkRateLimit } from "@/lib/platform/rateLimitMiddleware";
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

export async function POST(req: Request): Promise<Response> {
  const rl = checkRateLimit({ key: buildRegisterRateLimitKey(req.headers), max: 5, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED", message: "注册请求过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(getRetryAfterSeconds(rl.resetMs)) } },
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
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message ?? "输入校验失败" },
      { status: 400 },
    );
  }

  const { account, password, department, name } = parsed.data;
  const registerAccount = getRegisterAccount(account);

  const matches = await db.employeeRoster.findMany({
    where: buildRosterLookupWhere({ department, name }),
  });
  const rosterBlocker = getRosterMatchBlocker(matches, name);
  if (rosterBlocker) {
    return NextResponse.json(rosterBlocker.body, { status: rosterBlocker.status });
  }

  const rosterEntry = matches[0];
  const existing = await db.user.findUnique({
    where:
      registerAccount.accountField === "email"
        ? { email: registerAccount.accountValue }
        : { phone: registerAccount.accountValue },
  });
  if (existing) {
    return NextResponse.json(buildAccountTakenBody(registerAccount.isEmail), { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    const newUser = await db.$transaction(async (tx) => {
      const stillFree = await tx.employeeRoster.findUnique({
        where: { id: rosterEntry.id },
        select: { user_id: true, is_active: true },
      });
      const transactionBlocker = getTransactionRosterBlocker(stillFree, name);
      if (transactionBlocker) throw transactionBlocker;

      const u = await tx.user.create({
        data: buildUserCreateData({ account: registerAccount, name, passwordHash }),
      });
      await tx.employeeRoster.update({
        where: { id: rosterEntry.id },
        data: buildRosterUpdateData(u.id),
      });
      return u;
    });
    return NextResponse.json({ userId: newUser.id }, { status: 201 });
  } catch (error) {
    if (error instanceof RegisterError) {
      return NextResponse.json({ error: error.code, message: error.message }, { status: getRegisterErrorStatus(error) });
    }

    const uniqueConflictBody = getUniqueConflictBody(error, registerAccount.isEmail);
    if (uniqueConflictBody) {
      return NextResponse.json(uniqueConflictBody, { status: 409 });
    }

    console.error("[register] unexpected error:", error);
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "注册失败，请稍后重试" },
      { status: 500 },
    );
  }
}
