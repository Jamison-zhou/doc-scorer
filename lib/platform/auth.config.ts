/**
 * lib/platform/auth.config.ts —— Edge-safe NextAuth 配置(P3 Phase A 遗留 ① 真修)
 * ================================================================================
 *
 * 为何拆这一份(NextAuth v5 官方推荐)
 * -----------------------------------
 * Next.js 14 的 middleware.ts 默认在 **edge runtime** 执行。如果 middleware
 * 直接 import lib/platform/auth.ts 完整版 → 触发 webpack 把整个 import chain
 * (PrismaAdapter → @prisma/client → @prisma/adapter-pg → pg → Node 内建)
 * 编进 edge bundle → 启动时报 "nodeUtils.deprecate is not a function" 等
 * Node-only API 在 edge 里不存在的错误。
 *
 * NextAuth v5 官方解法:把配置拆成两份
 *   - **auth.config.ts**(本文件,edge-safe):只含 callbacks / pages / session /
 *     providers 占位 / 类型扩展 — 不依赖 DB / bcrypt / Prisma。middleware import 它。
 *   - **auth.ts**(完整版,nodejs-only):extends auth.config + 加 PrismaAdapter +
 *     真 Credentials.authorize 实现。/api/auth/[...nextauth] route handler import 它。
 *
 * 两份共享 secret + jwt/session callbacks → middleware 能正确解 jwt token 拿 role,
 * 但完全不感知 DB,edge bundle 干净。
 *
 * 顺手修 Phase A 遗留 ②(trustHost)
 * ---------------------------------
 * trustHost: true 让 NextAuth 接受任何 host(避开非 Vercel 部署的 UntrustedHost
 * 报错)。本系统部署在公司内网域名(如 doc-scorer.your-company.com),不是 Vercel,
 * 必须显式开。
 *
 * 参考:https://authjs.dev/getting-started/installation?framework=Next.js#edge-compatibility
 */

import type { NextAuthConfig } from "next-auth";
import type { Role } from "@/lib/generated/prisma";

export const authConfig = {
  // 信任所有 host(非 Vercel 环境必需,Phase A 遗留 ②)
  trustHost: true,

  // 自定义登录页路径(P3 Task 6 的 /login)
  pages: {
    signIn: "/login",
  },

  // Credentials Provider 强制要求 jwt strategy(spec §1.4)
  session: { strategy: "jwt" },

  // edge-safe 的占位 providers — 真实 Credentials.authorize 在 auth.ts 里 override
  // middleware 不会真调 sign in,所以空数组对 jwt session 校验无影响
  providers: [],

  // jwt + session 回调:共享给 edge(middleware)+ nodejs(API route)两端
  // 让 middleware 在 edge runtime 也能从 jwt token 解出 role,做 admin 路由判定
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        // 第一次 login 时(在 auth.ts authorize 成功后)把 id/role/permissions/pmc 注入 token
        token.uid = (user as { id: string }).id;
        token.role = (user as { role?: Role }).role;
        const perms = (user as { permissions?: string[] }).permissions;
        if (perms) token.permissions = perms;
        const pmc = (user as { password_must_change?: boolean }).password_must_change;
        token.password_must_change = pmc ?? false;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.uid as string;
        session.user.role = token.role as Role;
        session.user.permissions = (token.permissions as string[]) ?? [];
        session.user.password_must_change = (token.password_must_change as boolean) ?? false;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;

/* ------------------------------------------------------------------ *
 * 类型扩展:declare module
 * 放 edge-safe 这一份,middleware / API route 都能读到正确类型。
 * NextAuth 默认 Session.user 只有 { name, email, image },
 * 本系统需要 id + role,下面把扩展类型注入 next-auth / next-auth/jwt 模块声明。
 * ------------------------------------------------------------------ */

declare module "next-auth" {
  interface User {
    role?: Role;
    permissions?: string[];
    password_must_change?: boolean;
  }
  interface Session {
    user: {
      id: string;
      email: string | null;
      name: string;
      role: Role;
      permissions: string[];
      password_must_change: boolean;
      image?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    uid?: string;
    role?: Role;
    permissions?: string[];
    password_must_change?: boolean;
  }
}
