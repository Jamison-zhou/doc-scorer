import { z } from "zod";
import { optionalPasswordSchema } from "@/lib/platform/passwordSchema";

export const ADMIN_USER_ROLES = ["presales", "pm", "director", "admin"] as const;
export const INITIAL_PASSWORD_CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const createUserSchema = z.object({
  email: z.string().email({ message: "email invalid" }),
  name: z.string().min(1, "name required").max(50),
  role: z.enum(ADMIN_USER_ROLES).default("presales"),
  daily_quota: z.number().int().min(0).nullable().optional(),
  password: optionalPasswordSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export function normalizeUserEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getAdminUserQuota({
  role,
  daily_quota,
}: Pick<CreateUserInput, "role" | "daily_quota">): number | null {
  if (daily_quota !== undefined) return daily_quota;
  return role === "presales" ? 20 : null;
}

export function formatInitialPassword(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => INITIAL_PASSWORD_CHARS[byte % INITIAL_PASSWORD_CHARS.length])
    .join("");
}

export function buildAdminUserCreateData({
  email,
  name,
  role,
  dailyQuota,
  passwordHash,
}: {
  email: string;
  name: string;
  role: CreateUserInput["role"];
  dailyQuota: number | null;
  passwordHash: string;
}) {
  return {
    email,
    name,
    role,
    daily_quota: dailyQuota,
    password_hash: passwordHash,
    password_must_change: true,
    is_active: true,
  };
}

export function buildAdminUserCreateResponse({
  user,
  initialPassword,
  providedPassword,
}: {
  user: { id: string; email: string | null };
  initialPassword: string;
  providedPassword: string | undefined;
}) {
  return {
    id: user.id,
    email: user.email,
    ...(providedPassword ? {} : { initial_password: initialPassword }),
  };
}
