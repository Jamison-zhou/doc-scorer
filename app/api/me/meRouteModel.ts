import { quotaRemainingValue } from "@/lib/platform/quotaDisplay";

export interface MeUser {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
}

export interface MeQuota {
  used: number;
  limit: number;
  resetAt: Date;
}

export interface UserPatternRow {
  category: string;
  hit_count: number;
  last_30d_count: number;
  prev_30d_count: number;
}

export function buildMeUnauthorizedBody() {
  return { error: "UNAUTHORIZED" };
}

export function buildMeNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function mapUserPattern(pattern: UserPatternRow) {
  return {
    category: pattern.category,
    hit_count: pattern.hit_count,
    last_30d_count: pattern.last_30d_count,
    prev_30d_count: pattern.prev_30d_count,
    trend: Math.round(
      ((pattern.last_30d_count - pattern.prev_30d_count) / Math.max(pattern.prev_30d_count, 1)) * 100,
    ),
  };
}

export function buildMeResponse(user: MeUser, quota: MeQuota, rawPatterns: UserPatternRow[]) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    quota: {
      used: quota.used,
      limit: Number.isFinite(quota.limit) ? quota.limit : null,
      remaining: quotaRemainingValue(quota.used, quota.limit),
      resetAt: quota.resetAt.toISOString(),
    },
    patterns: rawPatterns.map(mapUserPattern),
  };
}

