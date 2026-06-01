import { AVATAR_EXT_TO_MIME, type AvatarExt } from "@/lib/platform/avatarStorage";

export interface AvatarReadAccessInput {
  targetUserId: string;
  sessionUserId: string | undefined;
  role: string | undefined;
  permissions: string[];
}

export interface AvatarReadAccessBlocker {
  status: 403;
  body: { error: "FORBIDDEN" };
}

export function buildAvatarReadUnauthorizedBody() {
  return { error: "UNAUTHORIZED" };
}

export function buildAvatarReadForbiddenBody() {
  return { error: "FORBIDDEN" as const };
}

export function buildAvatarReadNotFoundBody() {
  return { error: "NOT_FOUND" };
}

export function buildAvatarReadFailedBody() {
  return { error: "READ_FAILED" };
}

export function getAvatarReadAccessBlocker({
  targetUserId,
  sessionUserId,
  role,
  permissions,
}: AvatarReadAccessInput): AvatarReadAccessBlocker | null {
  const canReadOthers =
    role === "admin" ||
    permissions.includes("module:users") ||
    permissions.includes("module:cases");

  if (targetUserId !== sessionUserId && !canReadOthers) {
    return { status: 403, body: buildAvatarReadForbiddenBody() };
  }

  return null;
}

export function buildAvatarReadHeaders(ext: AvatarExt) {
  return {
    "Content-Type": AVATAR_EXT_TO_MIME[ext],
    "Cache-Control": "private, max-age=60",
  };
}
