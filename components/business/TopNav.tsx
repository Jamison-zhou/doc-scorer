"use client";

/**
 * TopNav —— 业务端顶部导航(P4 W3)
 *
 * 设计:
 *   - 64px 高,sticky top,白底 + 1px 底边
 *   - 左:wordmark "doc-scorer"(无 logo,纯文字 — Linear/Vercel 同款)
 *   - 右:用户菜单(头像首字母圆 32px + 邮箱小字 + 下拉)
 *
 * 复用 W1 共用组件:Avatar / Button(下拉里的"退出登录")
 *
 * 业务端唯一 nav,首页 + 报告页都用。/login 不用此 nav。
 * 管理端用单独的 admin layout(P4 W5)。
 */

import * as React from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { Avatar } from "@/components/ui";

interface TopNavProps {
  userName: string;
  userEmail: string;
  userRole: "presales" | "product" | "admin";
}

export function TopNav({ userName, userEmail, userRole }: TopNavProps) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  // 点击外部关闭下拉
  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const roleLabel = { presales: "售前", product: "产品", admin: "管理员" }[userRole];

  return (
    <header className="sticky top-0 z-30 h-16 bg-surface border-b border-rule">
      <div className="h-full max-w-[1440px] mx-auto px-8 flex items-center justify-between">
        {/* Wordmark */}
        <Link
          href="/"
          className="font-semibold text-base tracking-tight text-ink hover:text-ink-soft transition-colors duration-150 ease-out-quart"
        >
          doc-scorer
        </Link>

        {/* User menu */}
        <div className="relative" ref={ref}>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={open}
            className="flex items-center gap-2.5 rounded-full p-1 pr-3 hover:bg-surface-2 transition-colors duration-150 ease-out-quart"
          >
            <Avatar name={userName} email={userEmail} size={32} />
            <span className="text-sm text-ink-soft hidden md:block">{userEmail}</span>
          </button>

          {open && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-2 w-56 bg-surface border border-rule rounded-lg overflow-hidden"
            >
              {/* Identity card */}
              <div className="px-4 py-3 border-b border-rule">
                <p className="text-sm font-medium text-ink truncate">{userName}</p>
                <p className="text-xs text-ink-mute truncate mt-0.5">{userEmail}</p>
                <p className="text-xs text-ink-soft mt-1.5">{roleLabel}</p>
              </div>

              {/* Admin entry(仅 admin) */}
              {userRole === "admin" && (
                <Link
                  href="/admin/users"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="block px-4 py-2 text-sm text-ink hover:bg-surface-2 transition-colors duration-150 ease-out-quart"
                >
                  管理后台
                </Link>
              )}

              {/* 退出 */}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  signOut({ callbackUrl: "/login" });
                }}
                className="block w-full text-left px-4 py-2 text-sm text-bad hover:bg-surface-2 transition-colors duration-150 ease-out-quart border-t border-rule"
              >
                退出登录
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
