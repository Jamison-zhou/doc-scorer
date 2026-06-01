export interface PatternCandidatePromoteUser {
  id: string;
  email?: string | null;
}

export interface PatternCandidatePromoteSource {
  name: string;
  content: string;
}

export function buildPatternCandidateNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildPatternCandidateAlreadyPromotedBody(moduleId: string | null) {
  return {
    error: "ALREADY_PROMOTED",
    module_id: moduleId,
  };
}

export function buildPatternCandidateNameConflictBody(candidateName: string, moduleId: string) {
  return {
    error: "NAME_CONFLICT",
    message: `已存在同名标准模块: ${candidateName}`,
    module_id: moduleId,
  };
}

export function buildPatternCandidatePromotionSuccessBody(moduleId: string) {
  return {
    ok: true,
    module_id: moduleId,
  };
}

export function getPatternCandidatePromotedBy(user: PatternCandidatePromoteUser) {
  return user.email ?? user.id;
}

export function buildStandardModuleCreateData(
  candidate: PatternCandidatePromoteSource,
  promotedBy: string,
) {
  return {
    name: candidate.name,
    version: "v1.0",
    description: candidate.name,
    content: candidate.content,
    is_active: true,
    promoted_by: promotedBy,
  };
}

export function buildPatternCandidatePromoteUpdateData(
  moduleId: string,
  reviewerId: string,
  reviewedAt = new Date(),
) {
  return {
    status: "promoted" as const,
    promoted_to: moduleId,
    reviewer_id: reviewerId,
    reviewed_at: reviewedAt,
  };
}
