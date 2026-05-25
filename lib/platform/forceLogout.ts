import { db } from "./db";

export async function setForceLogoutNow(userId: string): Promise<void> {
  await db.user.update({
    where: { id: userId },
    data: { force_logout_at: new Date() },
  });
}

export async function isSessionForceLoggedOut(
  userId: string,
  tokenIssuedAtSec: number,
): Promise<boolean> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { force_logout_at: true },
  });
  const fla = user?.force_logout_at;
  if (!fla) return false;
  return tokenIssuedAtSec * 1000 < fla.getTime();
}
