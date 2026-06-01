import type { Prisma } from "@/lib/generated/prisma";

export interface ResetPasswordSelfGuardBody {
  error: "SELF_GUARD";
  message: string;
}

export interface ResetPasswordSelfGuard {
  status: 400;
  body: ResetPasswordSelfGuardBody;
}

export function getResetPasswordSelfGuard(
  targetUserId: string,
  currentUserId: string,
): ResetPasswordSelfGuard | null {
  if (targetUserId !== currentUserId) return null;

  return {
    status: 400,
    body: {
      error: "SELF_GUARD",
      message: "不能重置自己的密码,请走自服务改密入口",
    },
  };
}

export function buildResetPasswordTargetQuery(id: string) {
  return {
    where: { id },
    select: { id: true },
  } satisfies Prisma.UserFindUniqueArgs;
}

export function buildResetPasswordNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildResetPasswordUpdateData(passwordHash: string) {
  return {
    password_hash: passwordHash,
    password_must_change: true,
  };
}

export function buildResetPasswordSuccessBody(initialPassword: string) {
  return { ok: true, initial_password: initialPassword };
}
