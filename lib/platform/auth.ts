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
  email: string;
  name: string;
  role: Role;
}

/** bcrypt 包装。cost factor 10：seed / admin 改密 / 测试通用。 */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

/**
 * 业务核心：核验邮箱+密码。
 *
 * 流程：
 * 1. 锁定检查（getLockoutMs）→ throw `Error("ACCOUNT_LOCKED:<ms>")`
 * 2. 查 user（按 lowercase email）；不存在 / 已停用 → 写失败 + null
 * 3. bcrypt.compare → 不通过则写失败 + null
 * 4. 通过 → 写成功 + 更新 last_login_at + 返回 AuthorizedUser
 *
 * 所有路径都会写一行 LoginAttempt 用于审计 + 触发后续锁定计算。
 */
export async function authorizeUser(
  email: string,
  password: string,
  ip: string | null,
): Promise<AuthorizedUser | null> {
  const normalizedEmail = email.toLowerCase();

  // 1. 锁定检查（在查 user 之前，避免对锁定账号继续暴露 user 是否存在）
  const lockMs = await getLockoutMs(normalizedEmail);
  if (lockMs > 0) {
    await recordAttempt({
      email: normalizedEmail,
      ip,
      success: false,
      failureReason: "locked",
    });
    throw new Error(`ACCOUNT_LOCKED:${lockMs}`);
  }

  // 2. 查 user
  const user = await db.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    await recordAttempt({
      email: normalizedEmail,
      ip,
      success: false,
      failureReason: "no_user",
    });
    return null;
  }
  if (!user.is_active) {
    await recordAttempt({
      email: normalizedEmail,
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
      email: normalizedEmail,
      ip,
      success: false,
      failureReason: "bad_password",
    });
    return null;
  }

  // 4. 成功
  await recordAttempt({ email: normalizedEmail, ip, success: true });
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
export const { auth, handlers, signIn, signOut } = NextAuth({
  // PrismaAdapter 期望一个标准 PrismaClient 接口；driver adapter 改造后
  // 实例仍然兼容，类型上需要做一次 any 透传以避开 Prisma 7 的 generic 推断
  // 与 @auth/prisma-adapter 旧 type 之间的小差异。
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adapter: PrismaAdapter(db as any),
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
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
        return u
          ? { id: u.id, email: u.email, name: u.name, role: u.role }
          : null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        // 第一次 login：把 role / id 写入 token，之后每次 request 复用
        token.uid = (user as { id: string }).id;
        token.role = (user as { role?: Role }).role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.uid as string;
        session.user.role = token.role as Role;
      }
      return session;
    },
  },
});

/* ------------------------------------------------------------------ *
 * 类型扩展：declare module
 *
 * NextAuth 默认 Session.user 只有 { name, email, image }；本系统需要
 * id + role，下面把扩展类型注入 next-auth / next-auth/jwt 的模块声明。
 * ------------------------------------------------------------------ */

declare module "next-auth" {
  interface User {
    role?: Role;
  }
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: Role;
      image?: string | null;
    };
  }
}

import type {} from "next-auth/jwt";
declare module "next-auth/jwt" {
  interface JWT {
    uid?: string;
    role?: Role;
  }
}
