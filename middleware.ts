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

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/api/auth",
  // 关于页 — 项目介绍 + 开发者署名, 无敏感数据, 公开访问
  "/about",
  // 健康检查：docker healthcheck / Uptime Kuma / nginx upstream probe 无 cookie
  // 审查报告 🟡 #9
  "/api/health",
  // Next.js App Router metadata 路由 (浏览器拿 favicon 不带 cookie,必须放行)
  // 配合 matcher 的 .*\..* 排除规则, /icon-{hash}.png 等带后缀的也被绕开
  "/icon",
  "/apple-icon",
];
const ADMIN_PREFIXES = ["/admin", "/api/admin"];

/**
 * 路径 → 权限映射 (RBAC).
 * 路径前缀匹配第一个命中的规则; 只检查 admin 区路径.
 * 业务端路径只需登录(不在此映射, 走 admin 之外的"已登录放行").
 *
 * 注: action:* 类权限(导出/删除等)在具体 route handler 内调 requirePermission 校验,
 * middleware 只兜底"模块入口"权限.
 */
const ADMIN_PATH_PERMISSIONS: Array<{ prefix: string; permission: string }> = [
  // 现有功能模块
  { prefix: "/admin/cases", permission: "module:cases" },
  { prefix: "/admin/runlogs", permission: "module:runlogs" },
  { prefix: "/admin/samples", permission: "module:samples" },
  { prefix: "/admin/roster", permission: "module:roster" },
  { prefix: "/admin/users", permission: "module:users" },
  { prefix: "/admin/llm", permission: "module:llm" },
  { prefix: "/admin/snapshots", permission: "module:snapshots" },
  { prefix: "/admin/usage", permission: "module:usage" },
  { prefix: "/admin/maintenance", permission: "module:maintenance" },
  { prefix: "/admin/overview", permission: "module:overview" },
  { prefix: "/admin/standard-modules", permission: "module:standards" },
  { prefix: "/admin/standards", permission: "module:standards" },
  { prefix: "/admin/ops", permission: "module:ops" },
  { prefix: "/admin/settings", permission: "module:settings" },
  { prefix: "/admin/role-reference", permission: "module:users" },
  { prefix: "/admin/conversions", permission: "module:conversions" },
  // API 路由按对应 module 映射
  { prefix: "/api/admin/cases", permission: "module:cases" },
  { prefix: "/api/admin/runlogs", permission: "module:runlogs" },
  { prefix: "/api/admin/conversions", permission: "module:conversions" },
  { prefix: "/api/admin/runs", permission: "module:runlogs" }, // run-level 资源 (preview-html 等) 需要 runlogs 权限
  { prefix: "/api/admin/samples", permission: "module:samples" },
  { prefix: "/api/admin/roster", permission: "module:roster" },
  { prefix: "/api/admin/users", permission: "module:users" },
  { prefix: "/api/admin/llm", permission: "module:llm" },
  { prefix: "/api/admin/snapshots", permission: "module:snapshots" },
  { prefix: "/api/admin/usage", permission: "module:usage" },
  { prefix: "/api/admin/maintenance", permission: "module:maintenance" },
  { prefix: "/api/admin/pattern-candidates", permission: "module:standards" },
  { prefix: "/api/admin/standard-modules", permission: "module:standards" },
  { prefix: "/api/admin/sidebar-counts", permission: "module:overview" },
  { prefix: "/api/admin/search", permission: "module:overview" },
];

function getRequiredPermission(pathname: string): string | null {
  for (const rule of ADMIN_PATH_PERMISSIONS) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      return rule.permission;
    }
  }
  return null;
}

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

  // 3.2 force_logout_at: JWT.iat 早于 DB 写入时间则强制重登
  if (session.user.id) {
    try {
      const checkUrl = new URL("/api/auth/force-logout-check", req.url);
      const res = await fetch(checkUrl, {
        headers: { cookie: req.headers.get("cookie") ?? "" },
      });
      if (res.status === 401) {
        const url = req.nextUrl.clone();
        url.pathname = "/login";
        url.searchParams.set("callbackUrl", pathname);
        url.searchParams.set("reason", "session_expired");
        return NextResponse.redirect(url);
      }
    } catch {
      // 检查失败不阻断 (降级为仅 API requireUser 兜底)
    }
  }

  // 3.5 强制改密拦截 — password_must_change=true 时,只放行改密页和相关 API
  const pmc = session.user.password_must_change ?? false;
  if (pmc) {
    const allowedWhilePmc = ["/change-password", "/api/me/password", "/api/auth"];
    const isAllowed = allowedWhilePmc.some(
      (p) => pathname === p || pathname.startsWith(`${p}/`),
    );
    if (!isAllowed) {
      const url = req.nextUrl.clone();
      url.pathname = "/change-password";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  // 4. admin 路由权限校验
  const isAdminPath = ADMIN_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  if (isAdminPath) {
    const userPerms = (session.user.permissions ?? []) as string[];
    const requiredPerm = getRequiredPermission(pathname);
    // admin role 永远视为有所有权限 (避免 RBAC 上线前的旧 session permissions 数组为空时被误拦)
    const isAdminRole = session.user.role === "admin";

    // /admin 根路径 → 任何已登录有 admin 区任意 module 权限的用户都可访问(分发器)
    if (pathname === "/admin") {
      const hasAnyAdminAccess = isAdminRole || userPerms.some((p) => p.startsWith("module:"));
      if (!hasAnyAdminAccess) {
        if (pathname.startsWith("/api/")) {
          return NextResponse.json(
            { error: "FORBIDDEN", message: "无权访问 admin 区" },
            { status: 403 },
          );
        }
        return new NextResponse("Forbidden", { status: 403 });
      }
      return NextResponse.next();
    }

    // 具体路径必须有对应权限 (admin role 直接放行兜底)
    const allowed = isAdminRole
      ? true
      : requiredPerm
      ? userPerms.includes(requiredPerm)
      : false;

    if (!allowed) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          {
            error: "FORBIDDEN",
            message: requiredPerm
              ? `缺少权限: ${requiredPerm}`
              : "无权访问",
          },
          { status: 403 },
        );
      }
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
