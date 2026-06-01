import type { AttachSolutionAdminInput } from "@/lib/domain/cases/schemas";
import { attachSolutionAdminSchema } from "@/lib/domain/cases/schemas";
import type { Prisma } from "@/lib/generated/prisma";

export interface AdminCaseAttachSolutionInvalidInputBody {
  error: "INVALID_INPUT";
  message: string;
}

export type AdminCaseAttachSolutionBodyParseResult =
  | { ok: true; data: AttachSolutionAdminInput }
  | { ok: false; status: 400; body: AdminCaseAttachSolutionInvalidInputBody };

export interface AdminCaseSolutionCreateDataOptions {
  userId: string;
  caseTitle: string;
  text: string;
  title: string | undefined;
}

export function buildAdminCaseAttachSolutionInvalidJsonBody(): AdminCaseAttachSolutionInvalidInputBody {
  return { error: "INVALID_INPUT", message: "body must be JSON" };
}

export function parseAdminCaseAttachSolutionBody(
  body: unknown,
): AdminCaseAttachSolutionBodyParseResult {
  const parsed = attachSolutionAdminSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      body: {
        error: "INVALID_INPUT",
        message: parsed.error.issues[0]?.message ?? "validation failed",
      },
    };
  }

  return { ok: true, data: parsed.data };
}

export function buildAdminCaseAttachSolutionCaseQuery(id: string) {
  return {
    where: { id },
    select: { id: true, title: true, solution_id: true },
  } satisfies Prisma.ProjectCaseFindUniqueArgs;
}

export function buildAdminCaseAttachSolutionNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildAdminCaseAttachSolutionAlreadyAttachedBody() {
  return {
    error: "SOLUTION_ALREADY_ATTACHED",
    message: "该 case 已有方案,先解绑再换",
  };
}

export function buildAdminCaseSolutionCreateData({
  userId,
  caseTitle,
  text,
  title,
}: AdminCaseSolutionCreateDataOptions) {
  return {
    user_id: userId,
    title: title ?? `${caseTitle} · 方案`,
    body: text,
    source: "manual" as const,
  };
}

export function buildAdminCaseAttachSolutionUpdateData(solutionId: string) {
  return { solution_id: solutionId };
}

export function buildAdminCaseAttachSolutionSuccessBody(solutionId: string) {
  return { ok: true, solutionId };
}
