import { z } from "zod";
import { passwordSchema } from "@/lib/platform/passwordSchema";

export const PHONE_RE = /^1[3-9]\d{9}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

export const registerSchema = z
  .object({
    account: z.string().min(1, "账号不能为空"),
    password: passwordSchema,
    department: z.string().min(1, "请选择部门"),
    name: z.string().min(1, "请输入姓名").max(20, "姓名过长"),
  })
  .refine((data) => EMAIL_RE.test(data.account) || PHONE_RE.test(data.account), {
    message: "账号必须是邮箱或 11 位手机号",
    path: ["account"],
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export interface RegisterAccount {
  isEmail: boolean;
  accountField: "email" | "phone";
  accountValue: string;
}

export interface RosterMatch {
  id: string;
  user_id: string | null;
}

export interface TransactionRosterState {
  user_id: string | null;
  is_active: boolean;
}

export interface RegisterErrorBody {
  error:
    | "RATE_LIMITED"
    | "INVALID_INPUT"
    | "ROSTER_NOT_FOUND"
    | "ROSTER_AMBIGUOUS"
    | "ROSTER_ALREADY_REGISTERED"
    | "ACCOUNT_TAKEN"
    | "CONFLICT"
    | "INTERNAL_ERROR";
  message?: string;
}

export interface RegisterBlocker {
  status: 404 | 409;
  body: RegisterErrorBody;
}

export class RegisterError extends Error {
  constructor(
    public code: "ROSTER_NOT_FOUND" | "ROSTER_ALREADY_REGISTERED",
    message: string,
  ) {
    super(message);
    this.name = "RegisterError";
  }
}

export function buildRegisterRateLimitKey(headers: Headers): string {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return `register:${ip}`;
}

export function getRetryAfterSeconds(resetMs: number): number {
  return Math.ceil(resetMs / 1000);
}

export function getRegisterAccount(account: string): RegisterAccount {
  const trimmed = account.trim();
  const isEmail = EMAIL_RE.test(trimmed);

  return {
    isEmail,
    accountField: isEmail ? "email" : "phone",
    accountValue: isEmail ? trimmed.toLowerCase() : trimmed,
  };
}

export function buildRosterLookupWhere(input: Pick<RegisterInput, "department" | "name">) {
  return {
    department: input.department,
    name: input.name,
    is_active: true,
  };
}

export function getRosterMatchBlocker(matches: RosterMatch[], name: string): RegisterBlocker | null {
  if (matches.length === 0) {
    return {
      status: 404,
      body: { error: "ROSTER_NOT_FOUND", message: `该部门未找到姓名"${name}"，请联系管理员核实` },
    };
  }

  if (matches.length > 1) {
    return {
      status: 409,
      body: { error: "ROSTER_AMBIGUOUS", message: `该部门"${name}"匹配多人，请联系管理员人工核实` },
    };
  }

  if (matches[0]?.user_id) {
    return {
      status: 409,
      body: { error: "ROSTER_ALREADY_REGISTERED", message: `"${name}"已注册过账号，请直接登录或联系管理员` },
    };
  }

  return null;
}

export function getTransactionRosterBlocker(
  rosterState: TransactionRosterState | null,
  name: string,
): RegisterError | null {
  if (!rosterState || !rosterState.is_active) {
    return new RegisterError("ROSTER_NOT_FOUND", "花名册条目已失效");
  }

  if (rosterState.user_id) {
    return new RegisterError("ROSTER_ALREADY_REGISTERED", `"${name}"已被注册`);
  }

  return null;
}

export function buildUserCreateData({
  account,
  name,
  passwordHash,
}: {
  account: RegisterAccount;
  name: string;
  passwordHash: string;
}) {
  return {
    email: account.accountField === "email" ? account.accountValue : null,
    phone: account.accountField === "phone" ? account.accountValue : null,
    name,
    password_hash: passwordHash,
    role: "presales" as const,
    is_active: true,
  };
}

export function buildRosterUpdateData(userId: string) {
  return { user_id: userId };
}

export function getRegisterErrorStatus(error: RegisterError): 404 | 409 {
  return error.code === "ROSTER_NOT_FOUND" ? 404 : 409;
}

export function buildAccountTakenBody(isEmail: boolean): RegisterErrorBody {
  return { error: "ACCOUNT_TAKEN", message: isEmail ? "该邮箱已注册" : "该手机号已注册" };
}

export function getUniqueConflictBody(error: unknown, isEmail: boolean): RegisterErrorBody | null {
  const err = error as { code?: string; meta?: { target?: string[] } };
  if (err?.code !== "P2002") return null;

  const target = err.meta?.target ?? [];
  if (target.includes("email") || target.includes("phone")) {
    return buildAccountTakenBody(isEmail);
  }

  return { error: "CONFLICT", message: "唯一性冲突" };
}
