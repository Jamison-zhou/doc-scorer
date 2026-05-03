"use client";

/**
 * (auth) 路由共享 layout —— /login + /register 双栏壳子(P4 W2 Wave 3)
 * ============================================================================
 *
 * 设计目标
 * --------
 * /login 和 /register 共享同一个客户端 layout,导航不会 unmount,实现"无缝切换":
 *
 *   /login    → [角色 50%] | [表单 50%]   (角色在左)
 *   /register → [表单 50%] | [Mascot 50%] (角色在右,镜像翻转)
 *
 * 做法
 * ----
 * 1. **路由组** `app/(auth)/`:URL 不带 (auth),login/register URL 不变。
 * 2. **客户端 layout**:用 usePathname() 判定当前路由 → 决定哪边放角色 /
 *    哪边放表单。layout 本身不会随路由 unmount,只 re-render。
 * 3. **绝对定位 + transition: left**:两个 pane 各占 50% 宽,通过 left CSS 滑动
 *    互换位置(0% ↔ 50%),duration 500ms ease-out。
 * 4. **装饰区内容由 layout 决定**:
 *    - login:渲染 4 角色(components/business/AnimatedCharacters)
 *    - register:渲染单 Mascot(components/business/Mascot)
 *    - 切换路由 → 装饰内容 unmount/mount,用 fadeIn 动画淡入(出场不淡出 — 接受 React 即时 unmount)
 * 5. **AuthShellProvider**:表单的 isTyping / showPassword / passwordLength / mode
 *    通过 context 推到角色组件 — 它们不再是父子关系。
 *
 * 注意
 * ----
 * - layout 是 client → 不能 export metadata,各 page.tsx 自己 export。
 * - 已登录守卫(auth() + redirect)在 page.tsx server component 里做,layout 之前执行。
 * - 移动端(< lg):暂时只显示表单(隐藏装饰区),够用。
 */

import * as React from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { AuthShellProvider, useAuthShell } from "./AuthShellContext";
import AnimatedCharacters from "@/components/business/AnimatedCharacters";
import Mascot from "@/components/business/Mascot";

const SLIDE_MS = 500;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthShellProvider>
      <AuthShellInner>{children}</AuthShellInner>
    </AuthShellProvider>
  );
}

/** 拆 inner 是为了让 useAuthShell 在 Provider 之内可用 */
function AuthShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const isRegister = pathname.startsWith("/register");

  // 装饰区在哪边:login → 左 (left: 0)、register → 右 (left: 50%)
  const decorativeLeft = isRegister ? "50%" : "0%";
  const formLeft = isRegister ? "0%" : "50%";

  return (
    <div className="min-h-screen max-h-screen overflow-hidden relative bg-surface">
      {/* === 装饰区(角色 / mascot)=== */}
      <div
        className="absolute inset-y-0 hidden lg:block w-1/2 bg-gradient-to-br from-gray-400 via-gray-500 to-gray-600 text-white overflow-hidden"
        style={{
          left: decorativeLeft,
          transition: `left ${SLIDE_MS}ms cubic-bezier(0.25, 1, 0.5, 1)`,
        }}
      >
        <DecorativePane isRegister={isRegister} />
      </div>

      {/* === 表单区 === */}
      <div
        className="absolute inset-y-0 w-full lg:w-1/2 bg-surface overflow-y-auto"
        style={{
          left: formLeft,
          transition: `left ${SLIDE_MS}ms cubic-bezier(0.25, 1, 0.5, 1)`,
        }}
      >
        {/* key={pathname} 触发 fadeIn 动画在路由变化时重放 */}
        <div
          key={pathname}
          className="min-h-screen flex items-center justify-center p-8"
          style={{
            animation: `authPaneFadeIn ${SLIDE_MS}ms cubic-bezier(0.25, 1, 0.5, 1) both`,
          }}
        >
          {children}
        </div>
      </div>

      {/* keyframes 内联 — 避免污染 globals.css(只此 layout 用) */}
      <style jsx>{`
        @keyframes authPaneFadeIn {
          0% {
            opacity: 0;
            transform: translateY(8px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}

/**
 * 装饰区内容:
 * - 顶部 wordmark
 * - 中央角色(login=4 角色 / register=Mascot)
 * - 底部 footer 链接
 * - 背景网格 + blur 装饰球
 *
 * key={isRegister ? "register" : "login"} 让 4 角色和 Mascot 切换时
 * 各自独立 mount/unmount,不串状态。
 */
function DecorativePane({ isRegister }: { isRegister: boolean }) {
  const shell = useAuthShell();

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-12">
      {/* 顶部 wordmark */}
      <div className="relative z-20">
        <Link
          href="/"
          className="font-display text-xl font-semibold tracking-tight select-none hover:opacity-80 transition-opacity duration-150 ease-out"
        >
          doc-scorer
        </Link>
      </div>

      {/* 中部角色 */}
      <div
        key={isRegister ? "mascot" : "fourchars"}
        className="relative z-20 flex items-end justify-center h-[500px]"
        style={{
          animation: `authDecorFadeIn ${SLIDE_MS}ms cubic-bezier(0.25, 1, 0.5, 1) both`,
        }}
      >
        {isRegister ? (
          <Mascot
            isTyping={shell.isTyping}
            showPassword={shell.showPassword}
            passwordLength={shell.passwordLength}
            mode={shell.mode}
          />
        ) : (
          <AnimatedCharacters
            isTyping={shell.isTyping}
            showPassword={shell.showPassword}
            passwordLength={shell.passwordLength}
          />
        )}
      </div>

      {/* 底部链接 */}
      <div className="relative z-20 flex items-center gap-6 text-sm text-white/70">
        <Link
          href="/privacy"
          className="hover:text-white transition-colors duration-150 ease-out"
        >
          隐私政策
        </Link>
        <Link
          href="/terms"
          className="hover:text-white transition-colors duration-150 ease-out"
        >
          服务条款
        </Link>
      </div>

      {/* 装饰元素:网格 + blur 球 */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />
      <div className="absolute top-1/4 right-1/4 w-64 h-64 bg-gray-400/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 left-1/4 w-96 h-96 bg-gray-300/20 rounded-full blur-3xl pointer-events-none" />

      <style jsx>{`
        @keyframes authDecorFadeIn {
          0% {
            opacity: 0;
            transform: translateY(12px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
