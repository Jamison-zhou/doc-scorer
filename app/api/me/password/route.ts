import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { requireUser, BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import {
  buildPasswordBadOldBody,
  buildPasswordInvalidJsonBody,
  buildPasswordNotFoundBody,
  buildPasswordSameBody,
  buildPasswordSuccessBody,
  buildPasswordUnauthorizedBody,
  buildPasswordUpdateData,
  isSamePasswordInput,
  parsePasswordBody,
} from "./passwordRouteModel";

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requireUser();
  if (!a.ok) return a.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(buildPasswordInvalidJsonBody(), { status: 400 });
  }
  const parsed = parsePasswordBody(body);
  if (!parsed.ok) {
    return NextResponse.json(parsed.body, { status: parsed.status });
  }
  const { oldPassword, newPassword } = parsed.data;

  if (isSamePasswordInput(oldPassword, newPassword)) {
    return NextResponse.json(buildPasswordSameBody(), { status: 400 });
  }

  const userId = a.session.user.id;
  if (!userId) {
    return NextResponse.json(buildPasswordUnauthorizedBody(), { status: 401 });
  }

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { password_hash: true },
  });
  if (!user) {
    return NextResponse.json(buildPasswordNotFoundBody(), { status: 404 });
  }

  const ok = await bcrypt.compare(oldPassword, user.password_hash);
  if (!ok) {
    return NextResponse.json(buildPasswordBadOldBody(), { status: 401 });
  }

  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await db.user.update({
    where: { id: userId },
    data: buildPasswordUpdateData(newHash),
  });

  return NextResponse.json(buildPasswordSuccessBody());
}
