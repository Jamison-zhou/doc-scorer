/**
 * 全局路由守卫 (P3 Task 7 / Phase A 收尾)
 * ========================================
 *
 * 角色定位
 * --------
 * Next.js 14 root middleware —— 业务路由全覆盖的统一鉴权拦截器。
 * 处理三类路由：
 *   1. 公开路由 (/login + /api/auth/*)：未登录可访问
 *   2. admin 路由 (/admin + /api/admin)：必须 role=admin，否则 403
 *   3. 其他业务路由：必须登录，否则跳 /login?callbackUrl=<原路径>
 *
 * 集成方式：plan §Task7 选 B（手动 `await auth()`）
 * --------------------------------------------------
 * NextAuth v5 提供两种 middleware 风格：
 *   A. `export default auth(async (req) => { ... })` —— wrapper 自动注入 req.auth
 *   B. `export async function middleware(req) { const s = await auth(); ... }` —— 手动调用
 *
 * Plan 规定 B：原型签名稳定（Task 21 e2e p3_auth.test.ts 基于此 import），
 * 而且 `await auth()` 在 middleware 上下文里能直接读 cookie 解 JWT，
 * 无需 wrapper 多包一层。
 *
 * matcher 配置（关键）
 * --------------------
 * 不配 matcher 会拦截所有请求（包括 _next/static / favicon / 静态文件），
 * 拖慢一切。下面的 negative lookahead 排除：
 *   - _next/static、_next/image：Next.js 内部资源
 *   - favicon.ico：浏览器自动请求
 *   - 任何含点号的路径（.css / .js / .png / .woff 等静态文件）
 *
 * 注意：/api/auth/* **不**通过 matcher 排除，而是在函数内 PUBLIC_PATHS 白名单
 * 放行 —— 原因：matcher 排除后 NextAuth 自家的 GET /api/auth/session 等请求
 * 也不会走 middleware，但有些场景下我们仍想让 middleware 看见这些路径
 * （例如未来加访问日志）。函数内白名单更灵活。
 *
 * callbackUrl 安全
 * ----------------
 * 只把当前 pathname 写入 callbackUrl，pathname 永远是 / 开头的内部路径，
 * 天然不可能是 open redirect 攻击载荷。LoginForm (Task 6) 在读取 callbackUrl
 * 时会再做一次 startsWith("/") && !startsWith("//") 校验，双层保险。
 *
 * 测试策略
 * --------
 * 不写 middleware.test.ts —— mock NextRequest / NextResponse + NextAuth auth
 * 复杂度高于价值。真实路由守卫覆盖在 Task 21 (tests/integration/p3_auth.test.ts)
 * 的 supertest cookie jar e2e。
 */

import { NextResponse, type NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/lib/platform/auth.config";

// Edge-safe NextAuth 实例:只用 auth.config(无 PrismaAdapter / 无 db / 无 bcrypt),
// 在 edge runtime 仅校验 jwt session,不真 sign in/out。完整 auth (含 Credentials.authorize)
// 在 lib/platform/auth.ts(nodejs only),由 /api/auth/[...nextauth] route handler 消费。
const { auth } = NextAuth(authConfig);

const PUBLIC_PATHS = ["/login", "/register", "/reset-password", "/api/auth"];
const ADMIN_PREFIXES = ["/admin", "/api/admin"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. 公开路由直接放行（含 NextAuth 自家 handlers）
  if (
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    return NextResponse.next();
  }

  // 2. 读 session
  const session = await auth();

  // 3. 未登录 → 跳 /login?callbackUrl=<原路径>
  if (!session?.user) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(url);
  }

  // 4. admin 路由：必须 role=admin
  if (
    ADMIN_PREFIXES.some(
      (p) => pathname === p || pathname.startsWith(`${p}/`),
    )
  ) {
    if (session.user.role !== "admin") {
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  // 5. 其他 → 已登录，放行
  return NextResponse.next();
}

export const config = {
  // 匹配所有路由，但跳过：
  //   - _next/static / _next/image（Next.js 内部）
  //   - favicon.ico（浏览器自动请求）
  //   - 任何含点号的路径（.css / .js / .png / .woff 等静态资源）
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
