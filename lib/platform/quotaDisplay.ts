export function quotaRemainingValue(
  used: number,
  limit: number,
): number | null {
  if (!Number.isFinite(limit)) return null;
  return Math.max(0, limit - used);
}
