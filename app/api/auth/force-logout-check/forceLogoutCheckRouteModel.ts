export interface ForceLogoutCheckEnv {
  NEXTAUTH_SECRET?: string;
  AUTH_SECRET?: string;
}

export type ForceLogoutCheckIdentity =
  | { ok: true; userId: string; iat: number }
  | { ok: false; status: 401; body: ReturnType<typeof buildForceLogoutCheckUnauthorizedBody> };

export function getForceLogoutCheckSecret(env: ForceLogoutCheckEnv): string | undefined {
  return env.NEXTAUTH_SECRET || env.AUTH_SECRET || undefined;
}

export function buildForceLogoutCheckTokenOptions(
  req: Request,
  secret: string,
  nodeEnv: string | undefined,
) {
  return {
    req,
    secret,
    secureCookie: nodeEnv === "production",
  };
}

export function buildForceLogoutCheckMissingSecretBody() {
  return { ok: false };
}

export function buildForceLogoutCheckUnauthorizedBody() {
  return { ok: false };
}

export function buildForceLogoutCheckForcedBody() {
  return { ok: false, forced: true };
}

export function buildForceLogoutCheckSuccessBody() {
  return { ok: true };
}

export function getForceLogoutCheckIdentity(token: unknown): ForceLogoutCheckIdentity {
  const userId =
    token && typeof token === "object" && "uid" in token ? (token.uid as string | undefined) : undefined;
  const iat = token && typeof token === "object" && "iat" in token ? token.iat : undefined;

  if (!userId || typeof iat !== "number") {
    return { ok: false, status: 401, body: buildForceLogoutCheckUnauthorizedBody() };
  }

  return { ok: true, userId, iat };
}
