export type PatternCandidateReviewStatus = "rejected" | "pending";

export interface PatternCandidateDateFields {
  created_at: Date;
  updated_at: Date;
  reviewed_at: Date | null;
}

export interface PatternCandidatePatchStatusResult {
  ok: boolean;
  status?: PatternCandidateReviewStatus;
  body?: ReturnType<typeof buildPatternCandidateInvalidInputBody>;
}

export function buildPatternCandidateInvalidInputBody(message: string) {
  return { error: "INVALID_INPUT", message };
}

export function buildPatternCandidateNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildPatternCandidateDeleteBody() {
  return { ok: true };
}

export function serializePatternCandidateDetail<TCandidate extends PatternCandidateDateFields>(candidate: TCandidate) {
  return {
    ...candidate,
    created_at: candidate.created_at.toISOString(),
    updated_at: candidate.updated_at.toISOString(),
    reviewed_at: candidate.reviewed_at ? candidate.reviewed_at.toISOString() : null,
  };
}

export function parsePatternCandidatePatchStatus(body: unknown): PatternCandidatePatchStatusResult {
  const status = (body as { status?: string } | null)?.status;
  if (status === "rejected" || status === "pending") {
    return { ok: true, status };
  }

  return {
    ok: false,
    body: buildPatternCandidateInvalidInputBody("status must be 'rejected' or 'pending'; use /promote to promote"),
  };
}

export function buildPatternCandidateReviewUpdateData(
  status: PatternCandidateReviewStatus,
  reviewerId: string,
  reviewedAt = new Date(),
) {
  return {
    status,
    reviewer_id: reviewerId,
    reviewed_at: reviewedAt,
  };
}

export function buildPatternCandidateUpdateBody(updated: {
  id: string;
  status: string;
  reviewed_at: Date | null;
}) {
  return {
    ok: true,
    candidate: {
      ...updated,
      reviewed_at: updated.reviewed_at ? updated.reviewed_at.toISOString() : null,
    },
  };
}
