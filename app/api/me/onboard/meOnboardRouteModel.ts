type OnboardSession = {
  user?: {
    id?: string | null;
  } | null;
} | null | undefined;

export function getOnboardUserId(session: OnboardSession) {
  return session?.user?.id ?? null;
}

export function getOnboardUnauthorizedStatus() {
  return 401;
}

export function buildOnboardUnauthorizedBody() {
  return { error: "UNAUTHORIZED" };
}

export function buildOnboardUpdateManyArgs(userId: string, onboardedAt: Date) {
  return {
    where: { id: userId, onboarded_at: null },
    data: { onboarded_at: onboardedAt },
  };
}

export function buildOnboardSuccessBody() {
  return { ok: true };
}
