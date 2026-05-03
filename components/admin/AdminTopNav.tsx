"use client";

/**
 * AdminTopNav — /admin 顶部导航 (P4 Task 13)
 *
 * 10 个导航项:M0-M8 + 首页(M0-M5 在 P4 落地,M6-M8 标 P5 但路由占位)。
 * 当前路由高亮:精确匹配或前缀匹配 (/admin/users 也命中 /admin/users/[id])。
 * 右侧:用户名 + 退出 (signOut → /login)。
 *
 * 设计:sticky top + border-b + 横向 overflow-auto (10 项在窄屏可滚动);
 * 配色按项目调性 (slate token,不重彩),与 (auth) 卡片化风格保持一致克制。
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const ITEMS = [
  { href: "/admin", label: "首页" },
  { href: "/admin/users", label: "用户" },
  { href: "/admin/runlogs", label: "日志" },
  { href: "/admin/dictionaries", label: "字典" },
  { href: "/admin/llm", label: "LLM" },
  { href: "/admin/samples", label: "样本" },
  { href: "/admin/detectors", label: "健康度" },
  { href: "/admin/snapshots", label: "快照(P5)" },
  { href: "/admin/usage", label: "用量(P5)" },
  { href: "/admin/maintenance", label: "维护(P5)" },
] as const;

function isActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(href + "/");
}

export function AdminTopNav({ userName }: { userName: string }) {
  const pathname = usePathname();
  return (
    <header className="border-b bg-white sticky top-0 z-10">
      <nav className="max-w-7xl mx-auto px-4 h-12 flex items-center gap-1 overflow-x-auto">
        <span className="font-semibold mr-3 whitespace-nowrap">doc-scorer · admin</span>
        {ITEMS.map((it) => (
          <Link
            key={it.href}
            href={it.href}
            className={`text-sm px-2 py-1 rounded whitespace-nowrap ${
              isActive(pathname, it.href)
                ? "bg-slate-100 font-medium text-slate-900"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {it.label}
          </Link>
        ))}
        <span className="flex-1" />
        <span className="text-xs text-slate-500 whitespace-nowrap">{userName}</span>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="text-sm text-slate-600 hover:text-red-600 ml-2 whitespace-nowrap"
        >
          退出
        </button>
      </nav>
    </header>
  );
}
