import { z } from "zod";
import { ADMIN_USER_ROLES } from "../usersRouteModel";

export const patchUserSchema = z.object({
  role: z.enum(ADMIN_USER_ROLES).optional(),
  daily_quota: z.number().int().min(0).nullable().optional(),
  is_active: z.boolean().optional(),
  name: z.string().min(1).max(50).optional(),
});

export type PatchUserInput = z.infer<typeof patchUserSchema>;

export interface UserPatchBlocker {
  status: 400;
  body: {
    error: "INVALID_INPUT" | "SELF_GUARD";
    message: string;
  };
}

export function buildUserDetailResponse<TUser>(user: TUser) {
  return { user };
}

export function buildDeleteUserResponse() {
  return { ok: true };
}

export function getUserPatchBlocker({
  targetUserId,
  sessionUser,
  data,
}: {
  targetUserId: string;
  sessionUser: { id: string; role: string };
  data: PatchUserInput;
}): UserPatchBlocker | null {
  if (Object.keys(data).length === 0) {
    return { status: 400, body: { error: "INVALID_INPUT", message: "no fields to update" } };
  }

  if (targetUserId !== sessionUser.id) return null;

  if (data.role !== undefined && data.role !== sessionUser.role) {
    return { status: 400, body: { error: "SELF_GUARD", message: "不能修改自己的角色" } };
  }

  if (data.is_active === false) {
    return { status: 400, body: { error: "SELF_GUARD", message: "不能停用自己" } };
  }

  return null;
}

export function shouldForceLogoutAfterUserPatch(data: PatchUserInput): boolean {
  return data.is_active === false;
}

export function buildDeleteUserData() {
  return { is_active: false };
}

export function isPrismaRecordNotFoundError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2025";
}
