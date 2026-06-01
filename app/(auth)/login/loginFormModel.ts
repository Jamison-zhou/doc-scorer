import { z } from "zod";

const LOCKED_PREFIX = "ACCOUNT_LOCKED:";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
const PHONE_RE = /^1[3-9]\d{9}$/;

export const loginSchema = z.object({
  account: z
    .string()
    .min(1, { message: "请输入账号。" })
    .refine((value) => EMAIL_RE.test(value.trim()) || PHONE_RE.test(value.trim()), {
      message: "账号格式不正确,请检查后重试。",
    }),
  password: z.string().min(6, { message: "密码至少 6 位。" }),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

function formatLockoutMessage(raw: string): string {
  const ms = Number.parseInt(raw.slice(LOCKED_PREFIX.length), 10);
  if (!Number.isFinite(ms) || ms <= 0) return "账号已锁定,请稍后再试,或联系管理员。";
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `账号已锁定,约 ${minutes} 分钟后再试,或联系管理员。`;
}

export function mapLoginError(rawError: string): string {
  if (rawError.includes(LOCKED_PREFIX)) {
    const idx = rawError.indexOf(LOCKED_PREFIX);
    return formatLockoutMessage(rawError.slice(idx));
  }
  if (rawError === "CredentialsSignin") return "账号或密码不正确。";
  return rawError;
}

export function normalizeLoginAccount(account: string): string {
  const trimmed = account.trim();
  return EMAIL_RE.test(trimmed) ? trimmed.toLowerCase() : trimmed;
}

export function buildLoginCredentials(values: LoginFormValues, callbackUrl: string): {
  email: string;
  password: string;
  redirect: false;
  callbackUrl: string;
} {
  return {
    email: normalizeLoginAccount(values.account),
    password: values.password,
    redirect: false,
    callbackUrl,
  };
}
