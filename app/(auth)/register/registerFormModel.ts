import { z } from "zod";
import { passwordSchema } from "@/lib/platform/passwordSchema";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
export const PHONE_RE = /^1[3-9]\d{9}$/;

export const registerSchema = z
  .object({
    account: z
      .string()
      .min(1, { message: "请输入账号。" })
      .refine((value) => EMAIL_RE.test(value.trim()) || PHONE_RE.test(value.trim()), {
        message: "账号格式不正确,请检查后重试。",
      }),
    password: passwordSchema,
    confirm: z.string().min(1, { message: "请再次输入密码。" }),
    department: z.string().min(1, { message: "请选择部门。" }),
    name: z
      .string()
      .min(1, { message: "请输入姓名。" })
      .max(20, { message: "姓名最长 20 字。" }),
  })
  .refine((values) => values.password === values.confirm, {
    message: "两次输入的密码不一致。",
    path: ["confirm"],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export interface PasswordRule {
  label: string;
  test: (value: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  { label: "至少 8 个字符", test: (value) => value.length >= 8 },
  { label: "至少一个字母", test: (value) => /[A-Za-z]/.test(value) },
  { label: "至少一个数字", test: (value) => /\d/.test(value) },
];

export const STRENGTH_COLORS = ["#e5e7eb", "#ef4444", "#f59e0b", "#84cc16", "#22c55e"];

export function passwordStrengthCount(value: string): number {
  return PASSWORD_RULES.reduce((count, rule) => count + (rule.test(value) ? 1 : 0), 0);
}

export function normalizeAccount(account: string): string {
  const trimmed = account.trim();
  return EMAIL_RE.test(trimmed) ? trimmed.toLowerCase() : trimmed;
}

export function buildRegisterPayload(values: RegisterFormValues): {
  account: string;
  password: string;
  department: string;
  name: string;
} {
  return {
    account: normalizeAccount(values.account),
    password: values.password,
    department: values.department,
    name: values.name.trim(),
  };
}
