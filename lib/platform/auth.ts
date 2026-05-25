/**
 * NextAuth v5 配置（P3 Task 4）
 * ================================
 *
 * 角色定位
 * --------
 * 整个系统的认证入口。提供：
 * 1. `authorizeUser(email, password, ip)` — 纯业务函数，把"查 user + 比对密码 +
 *    锁定检查 + 写审计"封装成一个可独立单测的入口。
 * 2. `hashPassword(plain)` — bcrypt 包装，seed 脚本/admin 改密接口共用。
 * 3. NextAuth v5 标准 4 件套：`auth / handlers / signIn / signOut`。
 *    - 给 Task 5 (`app/api/auth/[...nextauth]/route.ts`) 包装 handlers
 *    - 给 Task 6 (`/login` 页) 调用 signIn
 *    - 给 Task 7 (`middleware.ts`) 用 auth() 守卫
 *
 * Session 策略：jwt（不是 database）
 * ----------------------------------
 * NextAuth v5 + Credentials Provider 强制要求 `strategy: "jwt"`——这是
 * NextAuth 自己的限制（Credentials 不走完整的 OAuth flow，无法和 Session
 * 表的 sessionToken 流程对齐）。Prisma adapter 仍然挂着，因为 Account /
 * VerificationToken / Session 表已经在 P1 schema 里建好了，备用，方便
 * 后续接 OAuth provider 时直接复用。
 *
 * 锁定语义：throw 而非返回 null
 * -----------------------------
 * authorize 锁定时 throw `Error("ACCOUNT_LOCKED:<ms>")`——NextAuth 会把它
 * 转换成 `CredentialsSignin` error 透传到前端，前端可以解析出剩余毫秒
 * 显示"还有 X 分钟后重试"。如果返回 null，前端只能笼统地说"账号或
 * 密码错误"，无法引导用户。
 *
 * 类型扩展（declare module）放本文件内
 * -----------------------------------
 * 不另起 next-auth.d.ts。原因：types 跟 auth.ts 高内聚，分开放 d.ts 时
 * 多个文件 import auth.ts 会让 type-only 的 `declare module` 副作用难追。
 * 模块增强放在被增强模块的"主文件"里是 TypeScript 社区常见做法。
 */

import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { getLockoutMs, recordAttempt } from "./auth-lockout";
import { checkRateLimit } from "./rateLimitMiddleware";
import { authConfig } from "./auth.config";
import type { Role } from "@/lib/generated/prisma";

/**
 * 启动校验：NextAuth v5 必须有 NEXTAUTH_SECRET (或 AUTH_SECRET) 才能加密 JWT session。
 * - production：缺则 throw,拒绝启动（避免裸奔上线）
 * - development：缺则 warn,NextAuth 会回落到内置临时 secret（每次重启失效,可用但不稳）
 *
 * 校验提到 module 顶层,Phase A Task 7 implementer 报的 Phase A 遗留 ③ 在此清理。
 */
const __authSecret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
if (!__authSecret) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[auth] NEXTAUTH_SECRET (or AUTH_SECRET) must be set in production. " +
        "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\""
    );
  }
  // dev：warn 但继续（vitest 单测有 vi.mock(\"next-auth\") 的环境会跳过此 warn 的副作用）
  console.warn(
    "[auth] NEXTAUTH_SECRET not set; NextAuth will use an unstable fallback (DEV ONLY). " +
      "Add NEXTAUTH_SECRET to .env.local before going to production."
  );
}

export interface AuthorizedUser {
  id: string;
  email: string | null;
  name: string;
  role: Role;
}

/** bcrypt cost factor。2026 年企业内网推荐 12（≈250ms/次，可接受）。 */
export const BCRYPT_ROUNDS = 12;

/** bcrypt 包装。cost factor BCRYPT_ROUNDS：seed / admin 改密 / 测试通用。 */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

const PHONE_RE = /^1[3-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

/**
 * 业务核心:核验账号(邮箱或手机号)+ 密码。P4 W2 加 phone 支持。
 *
 * 流程:
 * 1. 识别 account 是邮箱还是手机号 → normalizedAccount
 * 2. 锁定检查(getLockoutMs)→ throw `Error("ACCOUNT_LOCKED:<ms>")`
 * 3. 按 email 或 phone 查 user;不存在 / 已停用 → 写失败 + null
 * 4. bcrypt.compare → 不通过则写失败 + null
 * 5. 通过 → 写成功 + 更新 last_login_at + 返回 AuthorizedUser
 *
 * 所有路径都会写一行 LoginAttempt(用 normalizedAccount 作为 email 字段写,
 * 原因:lockout 跟 audit 表都用 email,改 schema 引入 account 字段成本更大)。
 */
export async function authorizeUser(
  account: string,
  password: string,
  ip: string | null,
): Promise<AuthorizedUser | null> {
  const trimmed = account.trim();
  const isEmail = EMAIL_RE.test(trimmed);
  const isPhone = PHONE_RE.test(trimmed);
  if (!isEmail && !isPhone) {
    return null; // 格式都不对,直接拒(不写 lockout 防恶意刷)
  }
  const normalizedAccount = isEmail ? trimmed.toLowerCase() : trimmed;

  // 0. IP 维度 fixed-window 限流：30 次/分钟
  //    防止攻击者切换 email 用同一 IP 撞库绕过 email 锁定
  if (ip) {
    const ipRl = checkRateLimit({ key: `login:${ip}`, max: 30, windowMs: 60_000 });
    if (!ipRl.allowed) {
      throw new Error(`LOGIN_RATE_LIMITED:${ipRl.resetMs}`);
    }
  }

  // 1. 锁定检查(用 normalizedAccount 作为 lockout key)
  const lockMs = await getLockoutMs(normalizedAccount);
  if (lockMs > 0) {
    await recordAttempt({
      email: normalizedAccount,
      ip,
      success: false,
      failureReason: "locked",
    });
    throw new Error(`ACCOUNT_LOCKED:${lockMs}`);
  }

  // 2. 按 email 或 phone 查 user
  const user = await db.user.findUnique({
    where: isEmail ? { email: normalizedAccount } : { phone: normalizedAccount },
  });
  if (!user) {
    await recordAttempt({
      email: normalizedAccount,
      ip,
      success: false,
      failureReason: "no_user",
    });
    return null;
  }
  if (!user.is_active) {
    await recordAttempt({
      email: normalizedAccount,
      ip,
      success: false,
      failureReason: "inactive",
    });
    return null;
  }

  // 3. 比对密码
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    await recordAttempt({
      email: normalizedAccount,
      ip,
      success: false,
      failureReason: "bad_password",
    });
    return null;
  }

  // 4. 成功
  await recordAttempt({ email: normalizedAccount, ip, success: true });
  await db.user.update({
    where: { id: user.id },
    data: { last_login_at: new Date() },
  });
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

/**
 * NextAuth v5 配置 + 标准 4 件套 export。
 *
 * Provider：Credentials only（P3 不接 OAuth；Session/Account 表先建着备用）
 * Adapter：PrismaAdapter(db) — 即便 jwt strategy 也保留，方便日后切回 database
 * Callbacks：把 user.role / user.id 通过 jwt → session 暴露到 session.user
 */
/**
 * NextAuth v5 完整版(nodejs runtime only,API route handler 用)
 *
 * 复用 auth.config.ts 的 edge-safe 部分(callbacks / session / pages / trustHost),
 * 在此叠加:
 *   - PrismaAdapter(依赖 DB,只能 nodejs runtime)
 *   - Credentials provider 含 authorize 完整逻辑(依赖 db / bcrypt / auth-lockout)
 *
 * 类型扩展(declare module)在 auth.config.ts(edge + nodejs 两端共享)。
 */
export const { auth, handlers, signIn, signOut } = NextAuth({
  ...authConfig,
  // PrismaAdapter 期望一个标准 PrismaClient 接口；driver adapter 改造后
  // 实例仍然兼容，类型上需要做一次 any 透传以避开 Prisma 7 的 generic 推断
  // 与 @auth/prisma-adapter 旧 type 之间的小差异。
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adapter: PrismaAdapter(db as any),
  // 替换 authConfig 的占位 providers,加入真 Credentials.authorize
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        // NextAuth v5 把 req 类型收紧了；headers 取 IP 兼容写法
        const ip =
          (req as { headers?: Headers })?.headers?.get?.("x-forwarded-for") ?? null;

        const u = await authorizeUser(email, password, ip);
        if (!u) return null;
        // RBAC: 登录时查权限,塞进 user → jwt callback 缓存到 token (避免 middleware 端查 DB)
        const { getRolePermissions } = await import("./permissions");
        const permsSet = await getRolePermissions(u.role);
        // 顺带读 password_must_change 字段 (强制首次改密)
        const fullUser = await db.user.findUnique({
          where: { id: u.id },
          select: { password_must_change: true },
        });
        return {
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role,
          permissions: Array.from(permsSet),
          password_must_change: fullUser?.password_must_change ?? false,
        };
      },
    }),
  ],
});

import type {} from "next-auth/jwt";
declare module "next-auth/jwt" {
  interface JWT {
    uid?: string;
    role?: Role;
  }
}

// =================================================================== //
// P4 Task 0 — admin / user 鉴权 helper
// -------------------------------------------------------------------- //
// Discriminated-union 返回:
//   - { ok: true, session } —— 路由继续处理
//   - { ok: false, response } —— 路由立即 `return r.response`
//
// 调用约定(所有 admin API 路由强制使用):
//   const a = await requireAdmin();
//   if (!a.ok) return a.response;
//   const session = a.session;  // role==admin 已校验
//
// 注意:Server Component (layout/page) 仍用 auth() + redirect(),不走此 helper
// (helper 返回 NextResponse,服务端组件不能 return Response)。
// =================================================================== //

import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getToken } from "next-auth/jwt";
import type { Session } from "next-auth";
import { isSessionForceLoggedOut } from "./forceLogout";

// auth() 是 overloaded (零参 path 返回 Session | null;多参形式给 middleware 用)。
// `Awaited<ReturnType<typeof auth>>` TS 会挑最后一个 overload (NextMiddleware),拿不到 Session。
// 这里显式标注 Session 类型,避开 overload 选择问题。
export type AuthOk = { ok: true; session: Session };
export type AuthFail = { ok: false; response: NextResponse };

// ----------------------------------------------------------------
// last_action_at 节流更新
// ----------------------------------------------------------------
// 单进程内存节流:同一 userId 5 分钟内最多写一次 last_action_at。
// fire-and-forget,不阻塞响应,失败静默。
// 注意:多实例(水平扩容)下节流退化为"每实例 5min 1 次",可接受。
// ----------------------------------------------------------------
const ACTION_THROTTLE_MS = 5 * 60 * 1000; // 5 分钟
const _lastActionUpdateAt = new Map<string, number>();

/** 导出供测试清空节流状态 */
export const _actionThrottleMap = _lastActionUpdateAt;

function touchLastActionAt(userId: string): void {
  const now = Date.now();
  const last = _lastActionUpdateAt.get(userId) ?? 0;
  if (now - last < ACTION_THROTTLE_MS) return;
  _lastActionUpdateAt.set(userId, now);
  void db.user
    .update({ where: { id: userId }, data: { last_action_at: new Date(now) } })
    .catch(() => {
      // 静默:节流写失败不影响业务
    });
}

async function rejectIfForceLoggedOut(userId: string): Promise<AuthFail | null> {
  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!secret) return null;
  let h: Awaited<ReturnType<typeof headers>>;
  try {
    h = await headers();
  } catch {
    return null;
  }
  const token = await getToken({
    req: { headers: h } as Parameters<typeof getToken>[0]["req"],
    secret,
    secureCookie: process.env.NODE_ENV === "production",
  });
  const iat = token?.iat;
  if (typeof iat !== "number") return null;
  if (await isSessionForceLoggedOut(userId, iat)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "SESSION_EXPIRED", message: "会话已失效,请重新登录" },
        { status: 401 },
      ),
    };
  }
  return null;
}

export async function requireUser(): Promise<AuthOk | AuthFail> {
  const session = (await auth()) as Session | null;
  if (!session?.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "UNAUTHORIZED", message: "未登录" },
        { status: 401 },
      ),
    };
  }
  const uid = (session.user as { id?: string }).id;
  if (uid) {
    const forced = await rejectIfForceLoggedOut(uid);
    if (forced) return forced;
    touchLastActionAt(uid);
  }
  return { ok: true, session };
}

export async function requireAdmin(): Promise<AuthOk | AuthFail> {
  const session = (await auth()) as Session | null;
  if (!session?.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "UNAUTHORIZED", message: "未登录" },
        { status: 401 },
      ),
    };
  }
  if (session.user.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "FORBIDDEN", message: "无权访问 — 需要管理员角色" },
        { status: 403 },
      ),
    };
  }
  const uid = (session.user as { id?: string }).id;
  if (uid) {
    const forced = await rejectIfForceLoggedOut(uid);
    if (forced) return forced;
    touchLastActionAt(uid);
  }
  return { ok: true, session };
}
