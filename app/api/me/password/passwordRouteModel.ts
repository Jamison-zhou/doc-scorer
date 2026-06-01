import { z } from "zod";
import { passwordSchema } from "@/lib/platform/passwordSchema";

const passwordBodySchema = z.object({
  oldPassword: z.string().min(1, "请输入旧密码"),
  newPassword: passwordSchema,
});

export type PasswordBody = z.infer<typeof passwordBodySchema>;

export type PasswordErrorCode = "INVALID_INPUT" | "SAME" | "UNAUTHORIZED" | "NOT_FOUND" | "BAD_OLD";

export interface PasswordErrorBody {
  error: PasswordErrorCode;
  message?: string;
}

export type PasswordBodyParseResult =
  | { ok: true; data: PasswordBody }
  | { ok: false; status: 400; body: PasswordErrorBody };

export function buildPasswordInvalidInputBody(message: string): PasswordErrorBody {
  return { error: "INVALID_INPUT", message };
}

export function buildPasswordInvalidJsonBody(): PasswordErrorBody {
  return buildPasswordInvalidInputBody("body must be JSON");
}

export function parsePasswordBody(body: unknown): PasswordBodyParseResult {
  const parsed = passwordBodySchema.safeParse(body);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }

  return {
    ok: false,
    status: 400,
    body: buildPasswordInvalidInputBody(parsed.error.issues[0]?.message ?? "校验失败"),
  };
}

export function isSamePasswordInput(oldPassword: string, newPassword: string): boolean {
  return oldPassword === newPassword;
}

export function buildPasswordSameBody(): PasswordErrorBody {
  return { error: "SAME", message: "新密码不能跟旧密码相同" };
}

export function buildPasswordUnauthorizedBody(): PasswordErrorBody {
  return { error: "UNAUTHORIZED" };
}

export function buildPasswordNotFoundBody(): PasswordErrorBody {
  return { error: "NOT_FOUND" };
}

export function buildPasswordBadOldBody(): PasswordErrorBody {
  return { error: "BAD_OLD", message: "旧密码不正确" };
}

export function buildPasswordUpdateData(newHash: string) {
  return { password_hash: newHash, password_must_change: false };
}

export function buildPasswordSuccessBody() {
  return { ok: true };
}

