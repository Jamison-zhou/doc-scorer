import type { Prisma } from "@/lib/generated/prisma";

export function buildLlmActivateLookupQuery(id: string) {
  return {
    where: { id },
    select: { id: true },
  } satisfies Prisma.LLMConfigFindUniqueArgs;
}

export function buildLlmDeactivateAllArgs() {
  return { data: { is_active: false } } satisfies Prisma.LLMConfigUpdateManyArgs;
}

export function buildLlmActivateArgs(id: string, updatedBy: string) {
  return {
    where: { id },
    data: { is_active: true, updated_by: updatedBy },
  } satisfies Prisma.LLMConfigUpdateArgs;
}

export function getLlmActivateUpdatedBy(user: { email?: string | null }) {
  return user.email ?? "admin";
}

export function buildLlmActivateNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildLlmActivateSuccessBody() {
  return { ok: true };
}
